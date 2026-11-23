import assert from "node:assert/strict";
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
    await page.getByRole("dialog", { name: "Записать клиента" }).waitFor();
    await page.getByText("Нерабочий день. Запись можно сохранить.").waitFor();
    await page.getByLabel("Клиент", { exact: true }).fill("Вымышленная клиентка · график");
    await page.getByLabel("Время записи").fill("11:20");
    await page.getByLabel("Длительность, мин").fill("30");
    await page.getByRole("button", { name: "Записать", exact: true }).click();
    await page.getByRole("link", { name: /Вымышленная клиентка · график/ }).waitFor();
    assert.equal(await user.inCabinet(async sql => (await sql`select a.duration_minutes from glow.appointments a
      join glow.clients c on c.id = a.client_id where c.name = 'Вымышленная клиентка · график'`)[0]?.duration_minutes), 30);

    await page.goto(`/cabinet?day=${fixture.tue}&view=week`);
    await page.locator(".wk").locator(`a[href="/cabinet?day=${fixture.wed}"]`).click();
    await page.waitForURL(`**/cabinet?day=${fixture.wed}`);
    await page.getByRole("navigation", { name: "Вид расписания" }).getByRole("link", { name: "Месяц" }).click();
    await page.locator(".ml").locator(`a[href="/cabinet?day=${fixture.thu}"]`).click();
    await page.waitForURL(`**/cabinet?day=${fixture.thu}`);

    const captureDirectory = process.env.N2_SCHEDULE_CAPTURE;
    if (captureDirectory) await mkdir(captureDirectory, { recursive: true });
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ["light", "dark"]) {
        await page.evaluate(value => { localStorage.setItem("glow-theme", value); document.documentElement.dataset.theme = value; }, theme);
        for (const [name, path, heading] of [
          ["settings", "/cabinet/settings", /^График работы$/],
          ["week", `/cabinet?day=${fixture.tue}&view=week`, /[0-9]+.*–.*[0-9]+/],
          ["month", `/cabinet?day=${fixture.tue}&view=month`, /Загрузка месяца/],
        ]) {
          await page.goto(path);
          await page.getByRole("heading", { name: heading }).first().waitFor();
          assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${name} ${width} ${theme}`);
          if (captureDirectory) await page.screenshot({ path: join(captureDirectory, `${name}-${width}-${theme}.png`), fullPage: true });
        }
      }
    }
    if (process.env.N2_SCHEDULE_LAYOUT === "1") {
      const guard = spawnSync(process.execPath, ["tests/n2-layout.mjs"], {
        env: { ...process.env, DEMO_CABINET_EMAIL: user.email, DEMO_CABINET_PASSWORD: user.password,
          N2_LAYOUT_SCOPE: "#schedule-work,#schedule-work-exceptions,.schedule-views,.schedule-capacity,.schedule-confirmation",
          N2_LAYOUT_PATHS: ["/cabinet/settings", `/cabinet?day=${fixture.tue}&view=week`,
            `/cabinet?day=${fixture.tue}&view=month`, `/cabinet/appointments/${fixture.appointment}`].join(",") },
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
  await uiChecks(user, fixture);
});
console.log("Ночные тесты расписания пройдены.");
