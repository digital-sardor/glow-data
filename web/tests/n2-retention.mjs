import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";
import { messageLink, renderTemplate } from "../features/retention/messages.ts";
import { summarizeQueue } from "../features/retention/queue.ts";

const phone = "+998 (90) 000-00-00";
const testDate = "2026-12-26";
const messenger = { name: "Дилноза Тестовая", phone, channel: "telegram" };
const telegram = new URL(messageLink(messenger, "debt", "{имя}, сумма: {сумма}", { amount: 400000 }));
assert.equal(telegram.origin, "https://t.me");
assert.equal(telegram.pathname, "/+998900000000");
assert.equal(telegram.searchParams.get("text"), "Дилноза, сумма: 400 000 сум");
assert.equal(new URL(messageLink({ ...messenger, channel: "whatsapp" }, "repeat")).pathname, "/998900000000");
assert.equal(messageLink({ ...messenger, phone: "123abc" }, "repeat"), null);
assert.equal(renderTemplate("{имя}: {окна}", { name: "Дилноза", windows: "четверг в 15:00" }), "Дилноза: четверг в 15:00");
assert.deepEqual(summarizeQueue([
  { clientId: "a", kind: "course", amount: 1200000 }, { clientId: "a", kind: "long", amount: 1000000 },
  { clientId: "a", kind: "debt", amount: 400000 }, { clientId: "b", kind: "birthday", amount: null },
]), { count: 2, priced: 1, total: 1200000, debt: 400000 });

async function seed(sql) {
  const [calendar] = await sql`select glow.business_date()::text as today`;
  await sql`update glow.profiles set owner_name = 'Ойдин'`;
  async function client(name, birthday = null) {
    const [row] = await sql`insert into glow.clients (name, phone, contact_channel, birthday)
      values (${name}, ${phone}, 'telegram', ${birthday}) returning id`;
    return row.id;
  }
  const [service] = await sql`insert into glow.services (name, price_sum, minutes)
    values ('Тестовая процедура', 1200000, 60) returning id`;
  const [plainService] = await sql`insert into glow.services (name, price_sum, minutes)
    values ('Приём без паспорта', 1000000, 60) returning id`;
  await sql`insert into glow.service_passports (service_id, repeat_from_days, repeat_to_days, control_days)
    values (${service.id}, 28, 35, 14)`;
  const course = await client("Дилноза Тестовая");
  const repeat = await client("Малика Повтор");
  const control = await client("Муниса Контроль");
  const cancelled = await client("Мадина Отмена");
  const long = await client("Феруза Давно");
  const birthday = await client("Нигора Именинница", "1990-01-01");
  const debt = await client("Сабина Долг");
  const booked = await client("Фарида Записана");
  const active = await client("Гулнора Сейчас");
  const [plan] = await sql`insert into glow.plans (client_id, name) values (${course}, 'Курс Дилнозы') returning id`;
  await sql`insert into glow.plan_steps (client_id, plan_id, service_id, position, status, window_from, window_to, estimate_sum)
    values (${course}, ${plan.id}, ${service.id}, 1, 'done', '2026-11-01', '2026-11-07', 1000000),
      (${course}, ${plan.id}, ${service.id}, 2, 'agreed', '2026-11-28', '2026-12-05', 1000000)`;
  async function visit(id, date, serviceId, amount = 1200000) {
    const [row] = await sql`insert into glow.visits (client_id, visited_on) values (${id}, ${date}) returning id`;
    await sql`insert into glow.charges (client_id, visit_id, service_id, recorded_on, amount_sum)
      values (${id}, ${row.id}, ${serviceId}, ${date}, ${amount})`;
    return row.id;
  }
  const repeatVisit = await visit(repeat, "2026-11-19", service.id);
  await visit(control, "2026-12-11", service.id);
  await visit(long, "2026-08-01", plainService.id);
  await visit(long, "2026-07-01", plainService.id, 1000000);
  await visit(booked, "2026-11-05", service.id);
  await sql`insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at, status)
    values (${cancelled}, ${service.id}, '2026-12-23', '13:00', 'cancelled'),
      (${booked}, ${service.id}, '2026-12-28', '13:00', 'booked')`;
  await sql`insert into glow.charges (client_id, service_id, recorded_on, amount_sum)
    values (${debt}, ${plainService.id}, '2026-12-20', 1000000)`;
  await sql`insert into glow.payments (client_id, recorded_on, amount_sum)
    values (${debt}, '2026-12-20', 600000)`;
  await sql`insert into glow.agreements (client_id, note, window_from, window_to)
    values (${active}, 'Обещали написать', glow.business_date(), glow.business_date() + 2)`;
  return { today: calendar.today, course, repeat, control, cancelled, long, birthday, debt, booked, active, repeatVisit, serviceId: service.id, plainServiceId: plainService.id };
}

async function checkQueue(user, id) {
  await user.inCabinet(async sql => {
    const rows = await sql`select client_id, kind, due::text, amount::text from glow.retention_due(${testDate})`;
    for (const kind of ["course", "repeat", "control", "cancelled", "long", "birthday", "debt"]) {
      const row = rows.find(row => row.client_id === id[kind] && row.kind === kind);
      assert.ok(row, kind);
    }
    assert.deepEqual([...new Set(rows.map(row => row.kind))], ["course", "repeat", "control", "cancelled", "long", "birthday", "debt"]);
    assert.equal(rows.find(row => row.kind === "birthday").due, "2027-01-01");
    assert.equal(rows.find(row => row.kind === "debt" && row.client_id === id.debt).amount, "400000");
    assert.equal(rows.find(row => row.kind === "long").amount, "1100000");
    assert.ok(rows.filter(row => row.client_id === id.booked).every(row => row.kind === "debt"));
    await sql`insert into glow.retention_preferences (client_id, snoozed_until, do_not_contact)
      values (${id.course}, ${testDate}::date + 7, false), (${id.control}, null, true)`;
    const hidden = await sql`select client_id from glow.retention_due(${testDate}) where client_id in (${id.course}, ${id.control})`;
    assert.deepEqual([...hidden], []);
    const later = await sql`select client_id from glow.retention_due(${testDate}::date + 7)
      where client_id in (${id.course}, ${id.control}) and kind = 'course'`;
    assert.deepEqual(later.map(row => row.client_id), [id.course]);
    await sql`insert into glow.retention_templates (key, body) values ('repeat', '{имя}, локальный шаблон')`;
  });
}

async function checkBrowser(user, id) {
  const browser = await browserForTest();
  try {
    const context = await browser.newContext({ baseURL: base.href, viewport: { width: 375, height: 812 }, hasTouch: true });
    let page = await context.newPage();
    const failures = [];
    page.on("pageerror", error => failures.push(error.message));
    await authenticate(page, user, false);
    const entry = page.getByRole("link", { name: "Открыть список" });
    if (!await entry.count()) {
      assert.notEqual(process.env.RETENTION_TEST_ENABLED, "1", "На тестовой сборке включите retention и templates");
      assert.equal((await page.goto("/cabinet/retention")).status(), 404);
      assert.equal(await page.getByRole("heading", { name: "Вернуть", exact: true }).count(), 0);
      console.log("Флажок выключен: «Вернуть» отсутствует, прямой маршрут отвечает 404.");
      return;
    }
    await entry.click();
    await page.waitForURL("**/cabinet/retention");
    for (const width of [375, 440, 768, 1440]) {
      if (width === 1440) {
        const desktop = await browser.newContext({ baseURL: base.href, viewport: { width, height: 900 } });
        page = await desktop.newPage();
        page.on("pageerror", error => failures.push(error.message));
        await authenticate(page, user, false);
        await page.goto("/cabinet/retention");
      } else {
        await page.setViewportSize({ width, height: width >= 768 ? 900 : 812 });
      }
      for (const theme of ["light", "dark"]) {
        await page.evaluate(value => localStorage.setItem("glow-theme", value), theme);
        await page.reload();
        await page.locator(`html[data-theme="${theme}"]`).waitFor();
        await page.getByRole("heading", { name: "Вернуть", exact: true }).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} ${theme}`);
        await screenshot(page, "queue", width, theme);
        await page.getByRole("button", { name: "Написать: Гулнора Сейчас" }).click();
        const sheet = page.getByRole("dialog", { name: "Написать: Гулнора Сейчас" });
        assert.match(await sheet.getByRole("textbox", { name: "Текст сообщения" }).inputValue(), /^Гулнора, локальный шаблон$/);
        assert.match(await sheet.getByRole("link", { name: "Открыть Telegram" }).getAttribute("href"), /^https:\/\/t\.me\/\+998900000000\?text=/);
        assert.ok(await sheet.evaluate(el => el.getBoundingClientRect().right <= innerWidth));
        await screenshot(page, "message", width, theme);
        await page.keyboard.press("Escape");
        await sheet.waitFor({ state: "hidden" });
      }
    }
    await page.getByRole("button", { name: "Написать: Гулнора Сейчас" }).click();
    const sheet = page.getByRole("dialog", { name: "Написать: Гулнора Сейчас" });
    await sheet.getByRole("button", { name: "WhatsApp", exact: true }).click();
    await sheet.getByRole("textbox", { name: "Текст сообщения" }).fill("Тестовое & сообщение");
    const link = sheet.getByRole("link", { name: "Открыть WhatsApp" });
    const href = new URL(await link.getAttribute("href"));
    assert.equal(href.origin, "https://wa.me");
    assert.equal(href.searchParams.get("text"), "Тестовое & сообщение");
    // Prevent even a test destination from being opened. The browser interaction still records the explicit click.
    await link.evaluate(el => el.addEventListener("click", event => event.preventDefault(), { once: true }));
    await link.click();
    assert.equal(await user.inCabinet(sql => sql`select id from glow.retention_touches`).then(rows => rows.length), 0);
    await sheet.getByRole("button", { name: "Отметить отправленным" }).click();
    await sheet.getByRole("button", { name: "Отметить отправленным" }).waitFor();
    await page.getByText(/Последнее сообщение/).first().waitFor();
    assert.equal(await user.inCabinet(sql => sql`select id from glow.retention_touches`).then(rows => rows.length), 1);
    await sheet.getByRole("button", { name: "Не беспокоить" }).click();
    await sheet.waitFor({ state: "hidden" });
    assert.equal(await page.getByRole("button", { name: "Написать: Гулнора Сейчас" }).count(), 0);
    await page.goto(`/cabinet/clients/${id.active}#retention-contact`);
    await page.getByRole("heading", { name: "Журнал касаний" }).waitFor();
    assert.equal(await page.locator("#retention-contact").getByText(/WhatsApp/).count(), 1);
    await page.getByRole("button", { name: "Возобновить напоминания" }).click();
    await page.getByRole("button", { name: "Не беспокоить" }).waitFor();
    await page.goto("/cabinet/settings#templates");
    await page.locator("#templates").getByText("Пора на повтор", { exact: true }).click();
    const editor = page.locator("#templates form").filter({ visible: true }).first();
    await editor.getByRole("textbox", { name: "Текст шаблона" }).fill("{имя}, тест настройки");
    await editor.getByRole("button", { name: "Сохранить шаблон" }).click();
    await editor.getByRole("button", { name: "Сохранить шаблон" }).waitFor();
    const [saved] = await user.inCabinet(sql => sql`select body from glow.retention_templates where key = 'repeat'`);
    assert.equal(saved.body, "{имя}, тест настройки");
    assert.deepEqual(failures, []);
    console.log("Браузер: список, черновик, явная отметка касания, «Не беспокоить», журнал, правка шаблона.");
  } finally {
    await browser.close();
  }
}

async function screenshot(page, part, width, theme) {
  const dir = process.env.TEST_SCREENSHOT_DIR;
  if (!dir) return;
  await mkdir(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `retention-${part}-${width}-${theme}.png`), animations: "disabled" });
}

await withTestCabinet("retention", async first => {
  const id = await first.inCabinet(seed);
  await checkQueue(first, id);
  await withTestCabinet("retention-other", async second => {
    await second.inCabinet(async sql => {
      assert.equal((await sql`select * from glow.retention_due(${testDate}, ${id.course})`).length, 0);
      assert.equal((await sql`select * from glow.retention_templates`).length, 0);
    });
    await assert.rejects(second.inCabinet(sql => sql`insert into glow.retention_preferences (client_id, do_not_contact) values (${id.active}, true)`), { code: "23503" });
  });
  await checkBrowser(first, id);
  if (process.env.RETENTION_LAYOUT === "1") {
    execFileSync(process.execPath, ["tests/n2-layout.mjs"], {
      cwd: new URL("..", import.meta.url), stdio: "inherit",
      env: { ...process.env, DEMO_CABINET_EMAIL: first.email, DEMO_CABINET_PASSWORD: first.password,
        N2_LAYOUT_PATHS: "/cabinet/retention,/cabinet/settings" },
    });
  }
});
console.log("Возврат А: семь причин, реальные суммы, дата, фильтры, ссылки и изоляция кабинетов.");
