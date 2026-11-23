import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join } from "node:path";
import ts from "typescript";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";

// Загружаем серверные функции Next.js для проверки в scoped-транзакции без HTTP.
const require = createRequire(import.meta.url);
const original = require.extensions[".ts"];
require.extensions[".ts"] = (module, filename) => {
  const source = readFileSync(filename, "utf8");
  const { outputText } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  });
  module._compile(outputText, filename);
};
const { addDays, bookingWarning, dayCapacity, endTime, mondayOf, monthRange } = require("../features/schedule/time.ts");
const { capacity, freeSlots, workHours } = require("../features/schedule/data.ts");
const { gapSuggestions } = require("../features/schedule/suggestions.ts");
const { bookGroup } = require("../features/schedule/group-booking.ts");
const { emptyHoursValue, reliability } = require("../features/schedule/metrics.ts");
const { waitingList } = require("../features/schedule/waitlist.ts");
if (original) require.extensions[".ts"] = original;
else delete require.extensions[".ts"];

assert.equal(endTime("23:55", 10), "00:05 (+1 день)");
assert.equal(dayCapacity({ from: "10:00", to: "12:00" }, [{ start: 570, end: 640 }]).bookedMinutes, 40);

async function seed(sql) {
  const [clock] = await sql`select glow.business_date()::text as today,
    to_char(glow.business_date() + interval '1 month', 'YYYY-MM') as month`;
  const first = monthRange(clock.month).from;
  const monday = mondayOf(addDays(first, 6));
  const tue = addDays(monday, 1), thu = addDays(monday, 3), sat = addDays(monday, 5), wed = addDays(monday, 2);
  await sql`insert into glow.schedule_week (weekday, starts_at, ends_at)
    values (1, '10:00', '19:00'), (3, '10:00', '19:00'), (5, '10:00', '19:00')`;
  await sql`insert into glow.schedule_exceptions (starts_on, ends_on, kind, starts_at, ends_at)
    values (${thu}, ${thu}, 'hours', '09:30', '11:45'), (${sat}, ${sat}, 'vacation', null, null)`;
  const [client] = await sql`insert into glow.clients (name) values ('Дилноза · расписание') returning id`;
  const [service] = await sql`insert into glow.services (name, minutes) values ('Курс · контрольный пример', 60) returning id`;
  const [firstVisit] = await sql`insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at, duration_minutes, confirmed_at)
    values (${client.id}, ${service.id}, ${tue}, '10:00', 45, now()) returning id`;
  await sql`insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at, duration_minutes, status)
    values (${client.id}, ${service.id}, ${tue}, '10:20', 40, 'booked'),
      (${client.id}, ${service.id}, ${tue}, '12:00', 30, 'no_show'),
      (${client.id}, ${service.id}, ${tue}, '13:00', 30, 'cancelled'),
      (${client.id}, ${service.id}, ${wed}, '12:00', null, 'booked'),
      (${client.id}, ${service.id}, ${thu}, '09:00', 45, 'booked')`;
  return { ...clock, tue, wed, thu, sat, client: client.id, service: service.id, appointment: firstVisit.id };
}

async function dataChecks(user, fixture) {
  await user.inCabinet(async sql => {
    const result = await capacity(fixture.month, sql);
    assert.equal(result.bookedMinutes, 75, "Пересечения считаются один раз. Учитывается часть записи в рабочих часах");
    assert.equal(result.freeMinutes + result.bookedMinutes, result.totalMinutes);
    assert.equal(result.loadPercent, Math.round(75 * 100 / result.totalMinutes));
    assert.ok(result.workdays > 0);
    assert.equal(result.days.find(day => day.date === fixture.sat).off, "Отпуск");
    const tue = result.days.find(day => day.date === fixture.tue);
    assert.equal(tue.appointments.length, 2);
    assert.equal(tue.appointments[0].minutes, 45);
    assert.equal(tue.appointments[0].confirmed, true);
    assert.equal(result.days.find(day => day.date === fixture.wed).appointments[0].minutes, 60, "Старая запись берёт длительность из услуги");

    const slots = await freeSlots(fixture.tue, fixture.sat, 30, sql);
    assert.equal(slots[0].time, "11:00");
    assert.equal(slots[0].leavesShortGap, false);
    assert.equal(slots.find(slot => slot.date === fixture.tue && slot.time === "11:15").leavesShortGap, true);
    assert.ok(!slots.some(slot => slot.date === fixture.wed || slot.date === fixture.sat));
    const rules = await workHours(fixture.tue, fixture.sat, sql);
    assert.match(bookingWarning(fixture.sat, "12:00", 30, rules), /Отпуск/);
    assert.match(bookingWarning(fixture.thu, "09:00", 30, rules), /выходит за рабочие часы/);
    assert.equal(bookingWarning(fixture.thu, "10:00", 30, rules), "");
    assert.equal(bookingWarning(fixture.tue, "10:00", 30, { weekly: [], exceptions: [] }), "");
    await assert.rejects(freeSlots(fixture.sat, fixture.tue, 30, sql), /Проверьте период/);

    const [unchanged] = await sql`update glow.appointments set scheduled_at = scheduled_at where id = ${fixture.appointment}
      returning confirmed_at is not null as confirmed`;
    assert.equal(unchanged.confirmed, true);
    const [changed] = await sql`update glow.appointments set scheduled_at = '10:05' where id = ${fixture.appointment}
      returning confirmed_at is not null as confirmed`;
    assert.equal(changed.confirmed, false);
    await sql`update glow.appointments set scheduled_at = '10:00', confirmed_at = null where id = ${fixture.appointment}`;
  });
  await withTestCabinet("schedule-other", async other => {
    await other.inCabinet(async sql => {
      assert.deepEqual(await workHours(undefined, undefined, sql), { weekly: [], exceptions: [] });
      assert.equal((await capacity(fixture.month, sql)).loadPercent, null);
      assert.deepEqual(await freeSlots(fixture.tue, fixture.sat, 30, sql), []);
      assert.equal((await sql`update glow.appointments set confirmed_at = now() where id = ${fixture.appointment} returning id`).length, 0);
    });
  });
}

async function planningChecks(user, fixture) {
  await user.inCabinet(async sql => {
    const suggestions = await gapSuggestions(sql, fixture.tue, 30);
    assert.ok(suggestions[0].slots.length);
    assert.equal(suggestions[0].slots[0].time, "11:00");
    assert.ok(suggestions.every(day => day.slots.every(slot => !slot.leavesShortGap)));

    const request = { clientId: fixture.client, requestKey: randomUUID(), planId: null, serviceId: fixture.service,
      first: fixture.tue, time: "15:00", count: 4, every: 7, minutes: 45 };
    const course = await bookGroup(sql, request);
    assert.equal(await bookGroup(sql, request), course);
    assert.equal((await sql`select id from glow.appointments where schedule_course_id = ${course}`).length, 4);
    await assert.rejects(bookGroup(sql, { ...request, requestKey: randomUUID(), time: "10:30" }), /подходящего окна нет/);
    await assert.rejects(bookGroup(sql, { ...request, requestKey: randomUUID(), first: fixture.sat }), /подходящего окна нет/);
    assert.equal((await sql`select id from glow.schedule_courses`).length, 1);

    const [plan] = await sql`insert into glow.plans (client_id,name) values (${fixture.client}, 'План · расписание') returning id`;
    await sql`insert into glow.plan_steps (client_id,plan_id,service_id,position)
      values (${fixture.client},${plan.id},${fixture.service},1),(${fixture.client},${plan.id},${fixture.service},2)`;
    const planned = await bookGroup(sql, { ...request, requestKey: randomUUID(), planId: plan.id, serviceId: null,
      time: "16:00", count: 0, minutes: 0 });
    assert.equal((await sql`select id from glow.appointments where schedule_course_id = ${planned} and plan_step_id is not null`).length, 2);
    assert.equal((await sql`select id from glow.plan_steps where plan_id = ${plan.id} and status = 'booked'`).length, 2);

    const past = addDays(fixture.today, -2);
    const [attended] = await sql`insert into glow.appointments (client_id,service_id,scheduled_on,scheduled_at,duration_minutes)
      values (${fixture.client}, ${fixture.service}, ${past},'10:00',60) returning id`;
    const [visit] = await sql`insert into glow.visits (client_id,appointment_id,visited_on)
      values (${fixture.client}, ${attended.id}, ${past}) returning id`;
    await sql`insert into glow.charges (client_id, visit_id, service_id, recorded_on, amount_sum)
      values (${fixture.client},${visit.id},${fixture.service},${past},1000000)`;
    await sql`insert into glow.appointments (client_id,scheduled_on,scheduled_at,status)
      values (${fixture.client},${past},'12:00','no_show')`;
    const [late] = await sql`insert into glow.appointments (client_id,scheduled_on,scheduled_at)
      values (${fixture.client},${fixture.today},'13:00') returning id`;
    await sql`update glow.appointments set status = 'cancelled' where id = ${late.id}`;
    assert.deepEqual(await reliability(sql, fixture.client), { attended: 1, missed: 1, late: 1, unknown: 1, percent: 33 });
    const result = await capacity(fixture.month, sql);
    const value = await emptyHoursValue(sql, result);
    assert.equal(value.minutes, result.freeMinutes);
    assert.equal(value.value, (1000000n * BigInt(value.minutes) + 30n) / 60n);

    const [waiting] = await sql`insert into glow.schedule_waitlist (client_id,earliest_on,latest_on,minutes,note)
      values (${fixture.client},${fixture.thu},${fixture.thu},30,'Днём') returning id`;
    const [entry] = await waitingList(sql, fixture.tue);
    assert.deepEqual(entry.suggestion, { date: fixture.thu, time: "09:45" });
    await sql`update glow.schedule_waitlist set resolved_at = now() where id = ${waiting.id}`;
    assert.deepEqual(await waitingList(sql, fixture.tue), []);
  });
  await withTestCabinet("schedule-planning-other", async other => {
    await other.inCabinet(async sql => {
      assert.equal((await sql`select id from glow.schedule_courses`).length, 0);
      assert.deepEqual(await waitingList(sql, fixture.tue), []);
      assert.equal((await reliability(sql, fixture.client)).percent, null);
    });
  });
}

async function planningUi(page, user, fixture) {
  const clientPath = `/cabinet/clients/${fixture.client}`;
  await page.goto(clientPath);
  const course = page.getByRole("heading", { name: "Запись курса", exact: true });
  if (!await course.isVisible()) {
    assert.notEqual(process.env.N2_SCHEDULE_ADVANCED, "1", "Для проверки планирования нужен стенд с открытыми флажками Б");
    return false;
  }
  const courseSection = page.locator("#schedule-course");
  await courseSection.getByText("Записать несколько приёмов", { exact: true }).click();
  await courseSection.getByLabel("Число процедур").fill("2");
  await courseSection.getByLabel("Первая дата").fill(fixture.tue);
  await courseSection.getByLabel("Время всех приёмов").fill("17:00");
  await courseSection.getByLabel("Интервал, дней").fill("7");
  await courseSection.getByLabel("Длительность, мин").fill("30");
  await courseSection.getByRole("button", { name: "Записать курс" }).click();
  await page.waitForURL("**#schedule-course");
  assert.equal(await user.inCabinet(async sql => (await sql`select id from glow.appointments
    where schedule_course_id is not null and scheduled_at = '17:00'`).length), 2);
  await page.getByRole("heading", { name: "Надёжность клиентки" }).waitFor();

  await page.getByText("Добавить в лист ожидания", { exact: true }).click();
  const waiting = page.locator("#schedule-waiting");
  await waiting.getByLabel("С даты").fill(fixture.thu);
  await waiting.getByLabel("По дату").fill(fixture.thu);
  await waiting.getByLabel("Длительность, мин").fill("30");
  await waiting.getByLabel("Пожелание").fill("Утром");
  await waiting.getByRole("button", { name: "Добавить в лист" }).click();
  await page.waitForURL("**#schedule-waiting");
  await waiting.getByText(/Утром/).waitFor();

  await page.goto(`/cabinet?day=${fixture.tue}`);
  const waitlist = page.locator("#schedule-waitlist");
  await waitlist.getByRole("link", { name: /09:45/ }).click();
  await page.waitForURL(url => url.searchParams.get("day") === fixture.thu && url.searchParams.get("time") === "09:45");
  const dialog = page.getByRole("dialog", { name: "Записать клиента" });
  await dialog.waitFor();
  await page.waitForFunction(() => document.querySelector('[role="dialog"] input[name="time"]')?.value === "09:45");
  assert.equal(await dialog.getByLabel("Время записи").inputValue(), "09:45");
  assert.equal(await dialog.getByLabel("Длительность, мин").inputValue(), "30");
  await dialog.getByText("Выбран существующий клиент").waitFor();
  await page.goto(`/cabinet?day=${fixture.tue}`);
  await waitlist.getByRole("button", { name: "Снять с ожидания" }).click();
  await waitlist.getByText("Добавьте клиентку в лист ожидания из её карточки.").waitFor();

  await page.getByText("Подобрать свободное время", { exact: true }).click();
  const gaps = page.locator("#schedule-gaps");
  await gaps.getByLabel("Длительность, мин").fill("25");
  await gaps.getByRole("button", { name: "Подобрать окна" }).click();
  await gaps.getByRole("form", { name: "Окна по 25 мин" }).getByRole("radio").first().click();
  await gaps.getByRole("button", { name: "Записать в это окно" }).click();
  await dialog.waitFor();
  assert.equal(await dialog.getByLabel("Длительность, мин").inputValue(), "25");
  return true;
}

async function uiChecks(user, fixture) {
  const browser = await browserForTest();
  const context = await browser.newContext({ baseURL: base.href, viewport: { width: 375, height: 900 },
    isMobile: true, hasTouch: true, locale: "ru-RU", timezoneId: "Asia/Tashkent" });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await authenticate(page, user, false);
    await page.goto("/cabinet/settings");
    const settings = page.getByRole("heading", { name: "График работы", exact: true });
    if (!await settings.isVisible()) {
      assert.notEqual(process.env.N2_SCHEDULE_UI, "1", "Для полного прогона нужен стенд с открытым schedule");
      console.log("Флажок выключен: экран графика скрыт. Проверены логика и изоляция.");
      return;
    }
    await page.getByRole("button", { name: "Сохранить график" }).click();
    await page.waitForURL("**/cabinet/settings#schedule-work");
    await page.getByRole("button", { name: "Добавить исключение" }).click();
    await page.waitForURL("**/cabinet/settings#schedule-work-exceptions");
    assert.ok(await user.inCabinet(async sql => (await workHours(fixture.today, fixture.today, sql)).exceptions.length));
    await page.getByRole("button", { name: "Убрать", exact: true }).first().click();
    await page.getByRole("button", { name: "Убрать", exact: true }).nth(2).waitFor({ state: "hidden" });

    await page.goto(`/cabinet/appointments/${fixture.appointment}`);
    await page.getByText(/10:00–10:45/).waitFor();
    await page.getByRole("button", { name: "Отметить «Подтвердила»" }).click();
    await page.getByRole("button", { name: "Снять подтверждение" }).waitFor();
    await page.getByText("Перенести запись", { exact: true }).click();
    await page.getByLabel("Новое время").fill("13:30");
    await page.getByRole("button", { name: "Перенести", exact: true }).click();
    await page.waitForURL(`**/cabinet?day=${fixture.tue}`);
    await page.goto(`/cabinet/appointments/${fixture.appointment}`);
    await page.getByText(/13:30–14:15/).waitFor();
    await page.getByRole("button", { name: "Отметить «Подтвердила»" }).waitFor();

    await page.goto(`/cabinet?day=${fixture.wed}#quick-appointment`);
    const booking = page.getByRole("dialog", { name: "Записать клиента" });
    await booking.waitFor();
    await booking.getByText("Нерабочий день. Запись можно сохранить.").waitFor();
    await booking.getByLabel("Клиент", { exact: true }).fill("Вымышленная клиентка · график");
    await booking.getByLabel("Время записи").fill("11:20");
    await booking.getByLabel("Длительность, мин").fill("30");
    await booking.getByRole("button", { name: "Записать", exact: true }).click();
    await page.getByRole("link", { name: /Вымышленная клиентка · график/ }).waitFor();
    assert.equal(await user.inCabinet(async sql => (await sql`select a.duration_minutes from glow.appointments a
      join glow.clients c on c.id = a.client_id where c.name = 'Вымышленная клиентка · график'`)[0]?.duration_minutes), 30);

    await page.goto(`/cabinet?day=${fixture.tue}&view=week`);
    await page.locator(".wk").locator(`a[href="/cabinet?day=${fixture.wed}"]`).click();
    await page.waitForURL(`**/cabinet?day=${fixture.wed}`);
    await page.getByRole("navigation", { name: "Вид расписания" }).getByRole("link", { name: "Месяц" }).click();
    await page.locator(".ml").locator(`a[href="/cabinet?day=${fixture.thu}"]`).click();
    await page.waitForURL(`**/cabinet?day=${fixture.thu}`);

    const advanced = await planningUi(page, user, fixture);

    const captureDirectory = process.env.N2_SCHEDULE_CAPTURE;
    if (captureDirectory) await mkdir(captureDirectory, { recursive: true });
    const visualPages = [
      ["settings", "/cabinet/settings", /^График работы$/],
      ["week", `/cabinet?day=${fixture.tue}&view=week`, /[0-9]+.*–.*[0-9]+/],
      ["month", `/cabinet?day=${fixture.tue}&view=month`, /Загрузка месяца/],
      ["appointment", `/cabinet/appointments/${fixture.appointment}`, /Подтверждение записи/],
      ...(advanced ? [
        ["planning", `/cabinet?day=${fixture.tue}`, /^День без дыр$/],
        ["client", `/cabinet/clients/${fixture.client}`, /^Запись курса$/],
      ] : []),
    ];
    const storageState = await context.storageState();
    for (const width of [375, 1440]) {
      const touch = width === 375;
      for (const theme of ["light", "dark"]) {
        const capture = await browser.newContext({ baseURL: base.href, viewport: { width, height: 900 },
          isMobile: touch, hasTouch: touch, locale: "ru-RU", timezoneId: "Asia/Tashkent",
          reducedMotion: "reduce", colorScheme: theme, storageState });
        try {
          await capture.addInitScript(value => localStorage.setItem("glow-theme", value), theme);
          const screen = await capture.newPage();
          for (const [name, path, heading] of visualPages) {
            await screen.goto(path);
            await screen.getByRole("heading", { name: heading }).first().waitFor();
            await screen.waitForFunction(value => document.documentElement.dataset.theme === value, theme);
            const size = await screen.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth }));
            assert.ok(size.viewport === width && size.content <= width + 1, `${name} ${width} ${theme}: ширина ${size.content}`);
            if (captureDirectory) await screen.screenshot({ path: join(captureDirectory, `${name}-${width}-${theme}.png`), fullPage: true });
          }
        } finally { await capture.close(); }
      }
    }
    if (process.env.N2_SCHEDULE_LAYOUT === "1") {
      const guard = spawnSync(process.execPath, ["tests/n2-layout.mjs"], {
        env: { ...process.env, DEMO_CABINET_EMAIL: user.email, DEMO_CABINET_PASSWORD: user.password,
          N2_LAYOUT_SCOPE: "#schedule-work,#schedule-work-exceptions,.schedule-views,.schedule-capacity,.schedule-confirmation,.schedule-planning",
          N2_LAYOUT_PATHS: visualPages.map(([, path]) => path).join(",") },
        stdio: "inherit",
      });
      assert.equal(guard.status, 0, "Страж вёрстки расписания");
    }
    assert.deepEqual(errors, []);
    console.log("График, предупреждение, перенос, подтверждение, неделя и месяц проверены в браузере, 375 и 1440, две темы.");
  } finally {
    await context.close();
    await browser.close();
  }
}

await withTestCabinet("schedule", async user => {
  const fixture = await user.inCabinet(seed);
  await dataChecks(user, fixture);
  await planningChecks(user, fixture);
  await uiChecks(user, fixture);
});
console.log("Ночные тесты расписания пройдены.");
