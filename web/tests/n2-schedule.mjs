import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import ts from "typescript";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";
import { audit } from "./n2-layout.mjs";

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
const { addDays, bookingWarning, dayCapacity, endTime, mondayOf, monthRange, occupiedIntervals } = require("../features/schedule/time.ts");
const { capacity, freeSlots, workHours } = require("../features/schedule/data.ts");
const { gapSuggestions } = require("../features/schedule/suggestions.ts");
const { bookGroup } = require("../features/schedule/group-booking.ts");
const { emptyHoursValue, reliability } = require("../features/schedule/metrics.ts");
const { waitingList } = require("../features/schedule/waitlist.ts");
const { uzbekHoliday } = require("../features/schedule/holidays.ts");
const { tomorrowSummary } = require("../features/schedule/tomorrow.ts");
const { readWorkplaces } = require("../features/schedule/workplaces.ts");
const { features } = require("../lib/features.ts");
if (original) require.extensions[".ts"] = original;
else delete require.extensions[".ts"];

assert.equal(endTime("23:55", 10), "00:05 (+1 день)");
assert.deepEqual(occupiedIntervals("2026-11-24", [{ date: "2026-11-23", time: "23:55", minutes: 10 }]),
  [{ start: 0, end: 5 }]);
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
  const allReady = [features.courseBooking, features.waitlist, features.scheduleGaps, features.clientReliability].every(feature => feature.ready);
  if (!allReady && process.env.N2_SCHEDULE_ADVANCED !== "1") return false;
  const clientPath = `/cabinet/clients/${fixture.client}`;
  // K, 24.11: «Запись курса» — строкой «Записать весь курс» в плане клиентки, отдельной карточки нет.
  await user.inCabinet(async sql => {
    const [plan] = await sql`insert into glow.plans (client_id,name) values (${fixture.client}, 'План · весь курс') returning id`;
    await sql`insert into glow.plan_steps (client_id,plan_id,service_id,position)
      values (${fixture.client},${plan.id},${fixture.service},1),(${fixture.client},${plan.id},${fixture.service},2)`;
  });
  await page.goto(clientPath + "#plans");
  const courseSection = page.locator("#plans");
  const course = courseSection.getByText(/^Записать весь курс · 2 процедуры$/);
  await course.waitFor({ timeout: 10000 }).catch(() => {});
  if (!await course.isVisible()) {
    assert.notEqual(process.env.N2_SCHEDULE_ADVANCED, "1", "Для проверки планирования нужен стенд с открытыми флажками Б");
    return false;
  }
  await course.click();
  await courseSection.getByLabel("Первая дата").fill(fixture.tue);
  await courseSection.getByLabel("Время всех приёмов").fill("17:00");
  await courseSection.getByLabel("Интервал, дней").fill("7");
  await courseSection.getByText(/^Даты: /).waitFor();
  await courseSection.getByRole("button", { name: "Записать курс" }).click();
  // Записанные шаги уходят из «незаписанных» — строка «Записать весь курс» пропадает.
  await courseSection.getByText(/^Записать весь курс/).waitFor({ state: "detached" });
  assert.equal(await user.inCabinet(async sql => (await sql`select id from glow.appointments
    where schedule_course_id is not null and scheduled_at = '17:00'`).length), 2);
  // «Надёжность клиентки» — строкой в шапке карточки (у клиентки стенда одна неявка и одна поздняя отмена).
  assert.equal(await page.getByTestId("client-reliability").innerText(), "1 неявка и 1 поздняя отмена из 3 записей");

  await page.goto(clientPath); // подвал карточки свёрнут на вкладке «План»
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
  await waitlist.getByText(/^Ждут свободного окна · 1$/).click();
  await waitlist.getByRole("link", { name: /09:45/ }).click();
  await page.waitForURL(url => url.searchParams.get("day") === fixture.thu && url.searchParams.get("time") === "09:45");
  const dialog = page.getByRole("dialog", { name: "Записать клиента" });
  await dialog.waitFor();
  await page.waitForFunction(() => document.querySelector('[role="dialog"] input[name="time"]')?.value === "09:45");
  assert.equal(await dialog.getByLabel("Время записи").inputValue(), "09:45");
  assert.equal(await dialog.getByRole("button", { name: "30", exact: true }).getAttribute("aria-pressed"), "true");
  await dialog.getByText("Выбран существующий клиент").waitFor();
  // Пометка надёжности при записи — та же строка, что в шапке карточки.
  assert.equal(await dialog.getByTestId("booking-reliability").innerText(), "1 неявка и 1 поздняя отмена из 3 записей");
  await page.goto(`/cabinet?day=${fixture.thu}`);
  await waitlist.getByText(/^Ждут свободного окна · 1$/).click();
  await waitlist.getByRole("link", { name: /09:45/ }).click();
  await page.waitForURL(url => url.searchParams.get("day") === fixture.thu && url.searchParams.get("time") === "09:45");
  await page.waitForFunction(() => document.querySelector('[role="dialog"] input[name="time"]')?.value === "09:45");
  assert.equal(await dialog.getByRole("button", { name: "30", exact: true }).getAttribute("aria-pressed"), "true");
  await page.goto(`/cabinet?day=${fixture.tue}`);
  await waitlist.getByText(/^Ждут свободного окна · 1$/).click();
  await waitlist.getByRole("button", { name: "Снять с ожидания" }).click();
  await waitlist.waitFor({ state: "detached" });

  // K, 24.11: «Свободные окна» — чипы под датой и временем в листе записи.
  await page.goto(`/cabinet?day=${fixture.tue}#quick-appointment`);
  await dialog.waitFor();
  await dialog.getByLabel("Дата записи").fill(fixture.thu);
  const chips = dialog.getByRole("group", { name: "Свободное время в этот день" }).getByRole("button");
  await chips.first().waitFor();
  assert.ok(await chips.count() >= 1 && await chips.count() <= 4, "от одного до четырёх окон");
  const picked = await chips.first().innerText();
  await chips.first().click();
  assert.equal(await dialog.getByLabel("Время записи").inputValue(), picked);
  return true;
}

async function preparationChecks(user, fixture) {
  assert.equal(uzbekHoliday("2026-03-20"), "Рамазан хайит");
  assert.equal(uzbekHoliday("2026-05-27"), "Курбан хайит");
  assert.equal(uzbekHoliday("2027-12-08"), "День Конституции Узбекистана");
  assert.equal(uzbekHoliday("2027-12-09"), null);
  await user.inCabinet(async sql => {
    const tomorrow = addDays(fixture.today, 1);
    const [client] = await sql`insert into glow.clients (name, contraindications)
      values ('Севара · подготовка', 'Отметка об аллергии у вымышленной клиентки') returning id`;
    const [product] = await sql`insert into glow.products (name,unit) values ('Препарат · контрольный пример','шт.') returning id`;
    await sql`insert into glow.service_passports (service_id,product_id,norm_milli) values (${fixture.service},${product.id},1000)`;
    const batches = await sql`insert into glow.batches (product_id,series,expires_on,unit_cost_sum) values
      (${product.id},'A',${fixture.today},400000),(${product.id},'B',${addDays(tomorrow, 7)},500000) returning id, series`;
    for (const batch of batches) {
      const isA = batch.series === "A";
      await sql`select glow.stock2_receive_valued(${batch.id},${fixture.today}::date,${isA ? 5000 : 1000},${isA ? 2000000 : 500000},${randomUUID()})`;
    }
    await sql`insert into glow.appointments (client_id,service_id,scheduled_on,scheduled_at,confirmed_at,status) values
      (${client.id},${fixture.service},${tomorrow},'11:00',null,'booked'),
      (${client.id},${fixture.service},${tomorrow},'14:00',now(),'booked'),
      (${client.id},${fixture.service},${tomorrow},'15:00',null,'cancelled')`;
    const data = await tomorrowSummary(sql, fixture.today);
    assert.equal(data.appointments.length, 2);
    assert.equal(data.unconfirmed, 1);
    assert.match(data.appointments[0].contraindications, /аллергии/);
    assert.equal(data.stock[0].needed, "2000");
    assert.equal(data.stock[0].available, "1000", "Просроченная партия исключена");
    assert.equal(await tomorrowSummary(sql, fixture.tue), null);
  });
  await withTestCabinet("schedule-prep-other", async other => {
    await other.inCabinet(async sql => {
      assert.deepEqual((await tomorrowSummary(sql)).appointments, []);
      assert.deepEqual(await readWorkplaces(sql), { places: [], days: [] });
    });
  });
}

async function calendarUi(page, user, fixture) {
  const allReady = [features.workplaces, features.calendar, features.tomorrow].every(feature => feature.ready);
  if (!allReady && process.env.N2_SCHEDULE_CALENDAR !== "1") return false;
  await page.goto("/cabinet/settings#settings-schedule");
  const places = page.getByRole("heading", { name: "Места работы", exact: true });
  if (!await places.isVisible()) {
    assert.notEqual(process.env.N2_SCHEDULE_CALENDAR, "1", "Для проверки календаря нужен стенд с открытыми флажками В");
    return false;
  }
  for (const [intro, name, address] of [
    ["Добавить первое место", "Первый кабинет", "Тестовая улица, 1"],
    ["Добавить второе место", "Второй кабинет", "Тестовая улица, 2"],
  ]) {
    const summary = page.getByText(intro, { exact: true });
    await summary.click();
    const section = page.locator("#schedule-workplaces details[open]").filter({ hasText: intro });
    await section.getByLabel("Название места").fill(name);
    await section.getByLabel("Адрес").fill(address);
    await section.getByRole("button", { name: "Сохранить место" }).click();
    await page.getByText(name, { exact: true }).first().waitFor();
  }
  const assigned = await user.inCabinet(readWorkplaces);
  assert.equal(assigned.places.length, 2);
  await page.getByText("Назначить место по дням недели", { exact: true }).click();
  const days = page.locator("#schedule-workplaces-days");
  await days.getByLabel("Вт", { exact: true }).selectOption(assigned.places[0].id, { force: true });
  await days.getByLabel("Чт", { exact: true }).selectOption(assigned.places[1].id, { force: true });
  await days.getByRole("button", { name: "Сохранить места по дням" }).click();
  await page.waitForURL("**#schedule-workplaces-days");
  assert.deepEqual((await user.inCabinet(readWorkplaces)).days.map(row => row.weekday), [1, 3]);
  await page.goto(`/cabinet/appointments/${fixture.appointment}`);
  await page.getByText(/Тестовая улица, 1/).waitFor();

  await page.goto("/cabinet");
  const prep = page.locator("#schedule-tomorrow");
  await prep.getByRole("heading", { name: "Подготовка к завтра" }).waitFor();
  await prep.getByText(/Без подтверждения: 1/).waitFor();
  await prep.getByText("Не хватает", { exact: true }).waitFor();
  await prep.getByText(/Противопоказания из карточки/).first().waitFor();
  await page.goto("/cabinet?day=2026-12-08&view=week");
  await page.locator(".schedule-holidays").getByRole("link", { name: /День Конституции Узбекистана/ }).waitFor();
  await page.goto("/cabinet?day=2026-12-08&view=month");
  await page.getByText("День Конституции Узбекистана", { exact: false }).first().waitFor({ state: "attached" });
  await page.locator(".schedule-holidays").getByRole("link", { name: /День Конституции Узбекистана/ }).click();
  await page.getByText("День Конституции Узбекистана", { exact: true }).waitFor();

  await page.goto("/cabinet/settings#schedule-calendar");
  const calendar = page.locator("#schedule-calendar");
  await calendar.getByRole("button", { name: "Создать ссылку" }).click();
  const field = calendar.getByLabel("Личная ссылка на календарь");
  await field.waitFor();
  const firstUrl = await field.inputValue();
  const response = await fetch(firstUrl);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-type"), /^text\/calendar/);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  const body = await response.text();
  assert.ok(body.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(body.includes("SUMMARY:Приём"));
  assert.ok(body.includes(`DTSTART:${fixture.tue.replaceAll("-", "")}T083000Z`));
  assert.doesNotMatch(body, /Севара|Дилноза|Курс|Тестовая улица|LOCATION|CONTRAINDICATIONS|DESCRIPTION/);

  const earlier = [...body.matchAll(/UID:(\S+)\r\n(?:(?!END:VEVENT)[\s\S])*?DTSTART:(\S+)/g)]
    .find(match => match[2] === `${fixture.tue.replaceAll("-", "")}T083000Z`);
  assert.ok(earlier);
  await user.inCabinet(sql => sql`update glow.appointments set scheduled_at = '13:35' where id = ${fixture.appointment}`);
  const moved = await (await fetch(firstUrl)).text();
  assert.ok(moved.includes(`UID:${earlier[1]}`));
  assert.ok(moved.includes(`DTSTART:${fixture.tue.replaceAll("-", "")}T083500Z`));

  await withTestCabinet("schedule-calendar-other", async other => {
    const token = randomBytes(32).toString("hex");
    const second = new URL(`/api/schedule/${token}.ics`, base);
    await other.inCabinet(async sql => {
      await sql`insert into glow.schedule_calendar_tokens (digest)
        values (${createHash("sha256").update(token).digest("hex")})`;
      const [client] = await sql`insert into glow.clients (name) values ('Чужой вымышленный клиент') returning id`;
      await sql`insert into glow.appointments (client_id,scheduled_on,scheduled_at) values (${client.id},${fixture.tue},'18:29')`;
    });
    const otherBody = await (await fetch(second)).text();
    assert.ok(otherBody.includes(`DTSTART:${fixture.tue.replaceAll("-", "")}T132900Z`));
    assert.ok(!otherBody.includes("T083500Z"));
    assert.ok(!moved.includes("T132900Z"));
  });

  await user.inCabinet(sql => sql`insert into glow.cabinet_prefs (key,value) values ('cabinet-tier','basic')
    on conflict (cabinet_id,key) do update set value='basic'`);
  assert.equal((await fetch(firstUrl)).status, 404);
  await user.inCabinet(sql => sql`update glow.cabinet_prefs set value='pro' where key='cabinet-tier'`);
  await calendar.getByRole("button", { name: "Заменить ссылку" }).click();
  await page.waitForFunction(previous => document.querySelector("#schedule-calendar input[readonly]")?.value !== previous, firstUrl);
  const nextUrl = await field.inputValue();
  assert.equal((await fetch(firstUrl)).status, 404);
  assert.equal((await fetch(nextUrl)).status, 200);
  await calendar.getByRole("button", { name: "Отозвать ссылку" }).click();
  await field.waitFor({ state: "hidden" });
  assert.equal((await fetch(nextUrl)).status, 404);
  assert.equal((await fetch(new URL("/api/schedule/invalid.ics", base))).status, 404);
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
    await page.goto(`/cabinet/appointments/${fixture.appointment}`);
    const heading = page.getByRole("heading", { name: "Дилноза · расписание" });
    const confirm = page.getByRole("button", { name: "Подтвердить" });
    if (await confirm.isVisible()) {
      const title = await heading.boundingBox();
      const button = await confirm.boundingBox();
      assert.ok(title && button && button.y >= title.y + title.height, "кнопка подтверждения не сжимает имя на 375 px");
      const visibleSubtitle = await page.locator(".page-sub").innerText();
      assert.ok(visibleSubtitle.includes("\nКурс · контрольный пример"), "название услуги начинается без точки");
    }

    await page.goto("/cabinet/settings#settings-schedule");
    await page.getByRole("heading", { name: "Настройки", exact: true }).waitFor();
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
    const added = page.locator("#schedule-work-exceptions li").filter({ hasText: "Выходной" });
    await added.getByRole("button", { name: "Убрать", exact: true }).click();
    await added.waitFor({ state: "hidden" });
    await page.locator("#schedule-work-exceptions form[aria-busy=true]").waitFor({ state: "hidden" });

    await page.goto(`/cabinet/appointments/${fixture.appointment}`);
    await page.getByText(/10:00–10:45/).waitFor();
    await page.getByRole("button", { name: "Подтвердить" }).click();
    await page.getByRole("button", { name: "Снять отметку" }).waitFor();
    await page.getByText("Перенести запись", { exact: true }).click();
    const past = addDays(fixture.today, -1);
    await user.inCabinet(async sql => {
      const [long] = await sql`insert into glow.services(name,minutes) values ('Приём · 75 минут',75) returning id`;
      await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
        values(${fixture.client}, ${long.id}, ${past}, '14:00'), (${fixture.client}, ${fixture.service}, ${past}, '16:00')`;
    });
    const movePage = `**/cabinet/appointments/${fixture.appointment}`;
    const submitMove = page.getByRole("button", { name: "Перенести", exact: true });
    const release = Promise.withResolvers();
    const lookup = request => request.method() === "POST" && request.headers()["next-action"] && new URL(request.url()).pathname.endsWith(fixture.appointment);
    await page.route(movePage, async route => {
      if (lookup(route.request())) await release.promise;
      await route.continue();
    });
    await Promise.all([page.waitForRequest(lookup), page.getByLabel("Новая дата").fill(fixture.today)]);
    await page.getByLabel("Новая дата").fill(fixture.thu);
    await page.getByLabel("Новая дата").fill(past);
    await page.getByText("Дата уже прошла.").waitFor();
    const conflict = page.getByText("В это время уже есть запись. Перенести можно и так.");
    await page.getByLabel("Новое время").fill("14:30");
    assert.equal(await submitMove.isDisabled(), true);
    await submitMove.evaluate(button => button.click());
    assert.equal(new URL(page.url()).pathname, "/cabinet/appointments/" + fixture.appointment, "Занятость ещё не загружена, перенос не отправляется");
    release.resolve();
    await conflict.waitFor();
    await page.unroute(movePage);
    await page.getByLabel("Новое время").fill("15:15");
    await conflict.waitFor({ state: "hidden" });
    await page.getByLabel("Длительность, мин").fill("46");
    await conflict.waitFor();
    await page.getByLabel("Длительность, мин").fill("45");
    await conflict.waitFor({ state: "hidden" });
    await page.getByLabel("Новое время").fill("16:00");
    await conflict.waitFor();
    await page.getByRole("button", { name: "Перенести", exact: true }).click();
    await page.waitForURL(url => url.pathname === "/cabinet" && url.searchParams.get("day") === past);
    await page.goto(`/cabinet/appointments/${fixture.appointment}`);
    await page.getByText("Перенести запись", { exact: true }).click();
    await page.getByLabel("Новая дата").fill(fixture.tue);
    const available = page.locator("#move-booking .gap-time").first();
    await available.waitFor({timeout:5000});
    const offered = (await available.innerText()).trim();
    await available.click();
    assert.equal(await page.getByLabel("Новое время").inputValue(),offered);
    await page.getByLabel("Новое время").fill("13:30");
    await page.getByRole("button", { name: "Перенести", exact: true }).click();
    await page.waitForURL(url => url.pathname === "/cabinet" && url.searchParams.get("day") === fixture.tue);
    const moved = page.locator(`a[href="/cabinet/appointments/${fixture.appointment}"]`).filter({ hasText: "13:30" });
    await moved.first().waitFor({state: "attached"});
    const bookedList = page.locator("#day-bookings details:not([open]) > summary").first();
    if (await bookedList.count()) await bookedList.click();
    await moved.first().click();
    await page.getByText(/13:30–14:15/).waitFor();
    await page.getByRole("button", { name: "Подтвердить" }).waitFor();

    await page.goto(`/cabinet?day=${fixture.wed}#quick-appointment`);
    const booking = page.getByRole("dialog", { name: "Записать клиента" });
    await booking.waitFor();
    const [next] = await user.inCabinet(sql => freeSlots(fixture.wed, addDays(fixture.wed, 7), 60, sql));
    assert.equal(await booking.getByLabel("Дата записи").inputValue(), next.date);
    assert.equal(await booking.getByLabel("Время записи").inputValue(), next.time);
    assert.equal(await booking.getByText(/выходит за рабочие часы|Нерабочий день/).count(), 0);
    await booking.getByLabel("Дата записи").fill(fixture.wed);
    await booking.getByText("Нерабочий день. Запись можно сохранить.").waitFor();
    await booking.getByLabel("Клиент", { exact: true }).fill("Вымышленная клиентка · график");
    await booking.getByLabel("Время записи").fill("11:20");
    await booking.getByRole("button", { name: "30", exact: true }).click();
    await booking.getByRole("button", { name: "Записать", exact: true }).click();
    const newBooking = page.locator("#day-bookings .appt").filter({hasText: "Вымышленная клиентка · график"});
    await newBooking.waitFor({state:"attached"});
    if (!(await newBooking.isVisible())) await page.locator("#day-bookings details:not([open]) > summary").click();
    await newBooking.waitFor();
    assert.equal(await user.inCabinet(async sql => (await sql`select a.duration_minutes from glow.appointments a
      join glow.clients c on c.id = a.client_id where c.name = 'Вымышленная клиентка · график'`)[0]?.duration_minutes), 30);

    await page.goto(`/cabinet?day=${fixture.tue}&view=week`);
    await page.locator(".wk").locator(`a[href="/cabinet?day=${fixture.wed}"]`).click();
    await page.waitForURL(url => url.pathname === "/cabinet" && url.searchParams.get("day") === fixture.wed);
    await page.getByRole("navigation", { name: "Вид расписания" }).getByRole("link", { name: "Месяц" }).click();
    await page.locator(".ml").locator(`a[href="/cabinet?day=${fixture.thu}"]`).click();
    await page.waitForURL(url => url.pathname === "/cabinet" && url.searchParams.get("day") === fixture.thu);

    const advanced = await planningUi(page, user, fixture);
    const extras = await calendarUi(page, user, fixture);

    const shortDay = addDays(fixture.tue, 35);
    const short = await user.inCabinet(async sql => (await sql`insert into glow.appointments
      (client_id, scheduled_on, scheduled_at, duration_minutes) values (${fixture.client}, ${shortDay}, '12:00', 5) returning id`)[0].id);
    await page.goto(`/cabinet?day=${shortDay}&view=week`);
    await page.locator(`.schedule-week-list .wk a[href="/cabinet/appointments/${short}"]`).waitFor();

    await user.inCabinet(async sql => {
      const [client] = await sql`insert into glow.clients(name) values ('Нилуфар Юсупова') returning id`;
      await sql`insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at, duration_minutes)
        values (${client.id}, ${fixture.service}, ${fixture.tue}, '13:30', 45)`;
    });
    const captureDirectory = process.env.N2_SCHEDULE_CAPTURE;
    if (captureDirectory) await mkdir(captureDirectory, { recursive: true });
    const visualPages = [
      ["settings", "/cabinet/settings#settings-schedule", /^График работы$/],
      ["week", `/cabinet?day=${fixture.tue}&view=week`, /[0-9]+.*–.*[0-9]+/],
      ["day", `/cabinet?day=${fixture.tue}`, /^Расписание$/],
      ["month", `/cabinet?day=${fixture.tue}&view=month`, /Загрузка месяца/],
      ["appointment", `/cabinet/appointments/${fixture.appointment}`, /Подтверждение записи/],
      ...(advanced ? [
        ["client", `/cabinet/clients/${fixture.client}#plans`, /^План процедур$/],
      ] : []),
      ...(extras ? [["tomorrow", "/cabinet", /Подготовка к завтра/]] : []),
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
            if (name === "month") {
              await screen.locator(".ml").waitFor();
              if (features.capacity.ready || process.env.N2_SCHEDULE_UI === "1") {
                await screen.getByRole("heading", { name: heading }).first().waitFor();
              }
            } else if (name === "appointment") {
              await screen.getByRole("group", { name: "Подтверждение записи" }).waitFor();
              await screen.getByText("Перенести запись", { exact: true }).click();
              await screen.getByLabel("Новая дата").fill(past);
              await screen.getByLabel("Новое время").fill("14:30");
              await screen.getByText("В это время уже есть запись. Перенести можно и так.").waitFor();
            } else {
              await screen.getByRole("heading", { name: heading }).first().waitFor();
            }
            await screen.waitForFunction(value => document.documentElement.dataset.theme === value, theme);
            if (name === "appointment") {
              const moveForm = screen.locator("form:has(.schedule-move-status)");
              await moveForm.scrollIntoViewIfNeeded();
              assert.deepEqual(await screen.evaluate(audit, {touch, scope: "form:has(.schedule-move-status)", viewportWidth: width}), [], "Вёрстка открытой формы переноса");
              if (captureDirectory) await moveForm.screenshot({ path: join(captureDirectory, `move-warning-${width}-${theme}.png`) });
            }
            if (name === "week") {
              await screen.evaluate(() => document.fonts.ready);
              assert.ok(await screen.locator(".schedule-week").evaluate(card =>
                Math.abs(card.getBoundingClientRect().width - document.querySelector(".page").getBoundingClientRect().width) <= 1), "Карточка недели занимает всю ширину страницы");
              assert.ok(await screen.locator(".wk-day-sum").evaluateAll(labels => labels.every(label => {
                const box = label.getBoundingClientRect(), head = label.closest("header").getBoundingClientRect();
                return box.right <= head.right + 1 && box.bottom <= head.bottom + 1;
              })), "Сводка каждого дня помещается в заголовок своей колонки");
              if (width === 1440) {
                const firstName = screen.locator(".wk-slot[data-lanes] .schedule-first-name").filter({ hasText: "Нилуфар" });
                await firstName.waitFor();
                assert.ok(await firstName.evaluate(el => el.scrollWidth <= el.clientWidth + 1), "Имя входит в узкую дорожку целиком");
              }
            }
            if (name === "day") {
              const clash = screen.locator(".appt-clash").first();
              await clash.waitFor({ state: "attached" });
              if (!await clash.isVisible()) await screen.locator("#day-bookings details:not([open]) > summary").click();
              assert.ok(await clash.evaluate(el => getComputedStyle(el).whiteSpace === "normal" && el.scrollWidth <= el.clientWidth + 1),
                "Предупреждение о пересечении переносится в пределах строки");
            }
            const size = await screen.evaluate(() => ({ viewport: innerWidth, content: document.documentElement.scrollWidth }));
            assert.ok(size.viewport === width && size.content <= width + 1, `${name} ${width} ${theme}: ширина ${size.content}`);
            if (captureDirectory) await screen.screenshot({ path: join(captureDirectory, `${name}-${width}-${theme}.png`), fullPage: true });
          }
        } finally { await capture.close(); }
      }
    }
    if (process.env.N2_SCHEDULE_LAYOUT === "1") {
      const guard = spawnSync(process.execPath, ["tests/n2-layout.mjs"], {
        env: { ...process.env, ...(captureDirectory ? { TMPDIR: resolve(captureDirectory) } : {}), DEMO_CABINET_EMAIL: user.email, DEMO_CABINET_PASSWORD: user.password,
          N2_LAYOUT_SCOPE: "#schedule-work,#schedule-work-exceptions,.schedule-views,.schedule-capacity,.schedule-confirmation,.schedule-planning,.schedule-advanced",
          N2_LAYOUT_PATHS: visualPages.map(([, path]) => path).join(",") },
        stdio: "inherit",
      });
      assert.equal(guard.status, 0, "Страж вёрстки расписания");
    }
    assert.deepEqual(errors, []);
    console.log("График, предупреждение, перенос, подтверждение, неделя и месяц проверены в браузере.");
    if (advanced) console.log("Запись курса, лист ожидания и подбор окон прошли браузерную проверку.");
    if (extras) console.log("Места, праздники, подготовка к завтра и подписка .ics прошли браузерную проверку.");
    console.log(`Проверено на 375 и 1440 в двух темах: ${visualPages.length * 4} видов.`);
  } finally {
    await context.close();
    await browser.close();
  }
}

await withTestCabinet("schedule", async user => {
  const fixture = await user.inCabinet(seed);
  await dataChecks(user, fixture);
  await planningChecks(user, fixture);
  await preparationChecks(user, fixture);
  await uiChecks(user, fixture);
});
console.log("Ночные тесты расписания пройдены.");
