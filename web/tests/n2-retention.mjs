import assert from "node:assert/strict";
import { createHash, randomBytes } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";
import { uzbekTemplates } from "../features/retention/uzbek.ts";
import { defaultTemplates, messageLink, renderTemplate } from "../features/retention/messages.ts";
import { contactCount, contactGroups, summarizeQueue } from "../features/retention/queue.ts";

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
for (const [language, windows, sentence, original] of [
  ["ru", "24 ноября в 15:15 или 25 ноября в 10:40", "Есть время: {окна}. Подберём?", defaultTemplates.repeat],
  ["uz", "24-noyabr soat 15:15 yoki 25-noyabr soat 10:40", "Bo‘sh vaqt: {окна}. Qulaymi?", uzbekTemplates.repeat],
]) {
  assert.equal(renderTemplate(sentence, {name:"Лола", language, windows}), sentence.replace("{окна}", windows));
  assert.doesNotMatch(renderTemplate(original, {name:"Лола", language}), /Есть время|Bo‘sh vaqt|\.\./);
}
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

const sample = [
  {clientId:"1",name:"Алёна",serviceName:"Уход",kind:"repeat",amount:100},
  {clientId:"1",name:"Алёна",serviceName:null,kind:"debt",amount:50},
  {clientId:"2",name:"Анна",serviceName:null,kind:"debt",amount:25},
];
assert.equal(contactCount(sample),2);
assert.equal(contactCount(sample.slice(1)),2);
assert.deepEqual(summarizeQueue(sample),{count:1,priced:1,total:100,debt:75});
const groups=(filter,search="")=>contactGroups(sample,["repeat","debt"],filter,search);
assert.deepEqual(groups("all").visible.flatMap(g=>g.rows),[sample[0],sample[2]]);
assert.deepEqual(groups("debt","АЛЕНА").visible[0].rows,[sample[1]]);
assert.equal(groups("all"," уход ").clients.size,1);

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
    // При открытом «Плане дня» вход в «Вернуть» — ссылка внизу плана (K, круг 6), иначе — блок «Вернуть».
    const entry = page.getByRole("link", { name: /^(Открыть список|Весь список «Вернуть»)$/ });
    if (!await entry.count()) {
      assert.notEqual(process.env.RETENTION_TEST_ENABLED, "1", "На тестовой сборке включите retention и templates");
      assert.equal((await page.goto("/cabinet/retention")).status(), 404);
      assert.equal(await page.getByRole("heading", { name: "Вернуть", exact: true }).count(), 0);
      console.log("Флажок выключен: «Вернуть» отсутствует, прямой маршрут отвечает 404.");
      return;
    }
    await entry.click();
    await page.waitForURL("**/cabinet/retention");
    const search = page.getByPlaceholder("Имя или услуга");
    await search.fill("Нет совпадений 777");
    await page.getByRole("button",{name:"Сбросить поиск и фильтр"}).click();
    await search.fill("гулнора сейчас");
    const matches = page.locator('button[aria-label^="Написать:"]');
    assert.equal(await matches.count(),1);
    await matches.click();
    const booking = page.getByRole("dialog").getByRole("link",{name:"Записать клиента"});
    assert.equal(await booking.getAttribute("href"),"/cabinet?client="+id.active+"#quick-appointment");
    await booking.click();
    await page.getByRole("dialog",{name:"Записать клиента"}).getByText("Выбран существующий клиент").waitFor({timeout:10000});
    await page.goto("/cabinet/retention",{waitUntil:"networkidle"});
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
        await page.waitForLoadState("networkidle");
        await page.getByRole("heading", { name: "Вернуть", exact: true }).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} ${theme}`);
        await screenshot(page, "queue", width, theme);
        await page.getByRole("button", { name: "Написать: Гулнора Сейчас" }).click();
        const sheet = page.getByRole("dialog", { name: "Написать: Гулнора Сейчас" });
        await sheet.waitFor({timeout:10000}).catch(async err => {
          throw new Error("Черновик после нажатия: " + await page.locator('[role="dialog"]').allTextContents(), {cause:err});
        });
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
    await sheet.getByRole("button", { name: "O‘zbekcha", exact: true }).click();
    await sheet.getByText("Нужна вычитка носителем", { exact: true }).waitFor();
    assert.match(await sheet.getByRole("textbox", { name: "Текст сообщения" }).inputValue(), /^Гулнора, assalomu alaykum!/);
    await sheet.getByRole("button", { name: "Русский", exact: true }).click();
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
    await page.locator("#templates").getByText("Пора на повтор", { exact: true }).filter({ visible: true }).click();
    const editor = page.locator("#templates form").filter({ visible: true }).first();
    await editor.getByRole("textbox", { name: "Текст шаблона" }).fill("{имя}, тест настройки");
    await editor.getByRole("button", { name: "Сохранить шаблон" }).click();
    await editor.getByRole("button", { name: "Сохранить шаблон" }).waitFor();
    const [saved] = await user.inCabinet(sql => sql`select body from glow.retention_templates where key = 'repeat'`);
    assert.equal(saved.body, "{имя}, тест настройки");
    await page.locator("#templates").getByText("Шаблоны на узбекском", { exact: true }).click();
    const uzSettings = page.locator("#templates summary").filter({ hasText: /^Шаблоны на узбекском$/ }).locator("..");
    await uzSettings.getByText("Нужна вычитка носителем", { exact: true }).waitFor();
    await uzSettings.getByText("Пора на повтор", { exact: true }).click();
    const uzEditor = uzSettings.locator("form").filter({ visible: true }).first();
    await uzEditor.getByRole("textbox", { name: "Текст шаблона" }).fill("{имя}, salom!");
    await Promise.all([
      page.waitForResponse(response => response.request().method() === "POST" && new URL(response.url()).pathname === "/cabinet/settings"),
      uzEditor.getByRole("button", { name: "Сохранить шаблон" }).click(),
    ]);
    const [savedUz] = await user.inCabinet(sql => sql`select body from glow.retention_templates where key = 'repeat_uz'`);
    assert.equal(savedUz.body, "{имя}, salom!");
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

async function seedGrowth(sql) {
  const [clock] = await sql`select glow.business_date()::text as today, (glow.business_date() + 1)::text as tomorrow`;
  await sql`update glow.profiles set owner_name = 'Ойдин'`;
  const [service] = await sql`insert into glow.services (name, price_sum, minutes)
    values ('Уход из теста', 1000000, 60) returning id`;
  await sql`insert into glow.service_passports (service_id, repeat_from_days, repeat_to_days) values (${service.id}, 28, 35)`;
  const clients = await sql`insert into glow.clients (name, phone, contact_channel, source)
    values ('Дилноза Уход', ${phone}, 'telegram', 'По рекомендации'), ('Мадина Кампания', ${phone}, 'whatsapp', 'Instagram'),
      ('Гулнора Цепочка', ${phone}, 'telegram', 'По рекомендации'), ('Малика Срок', ${phone}, 'telegram', '')
    returning id, name`;
  const [care, campaign, referral, recent] = clients;
  const visits = await sql`insert into glow.visits (client_id, visited_on) values
    (${care.id}, glow.business_date() - 2), (${campaign.id}, glow.business_date() - 120),
    (${referral.id}, glow.business_date() - 16), (${recent.id}, glow.business_date() - 26)
    returning id, client_id, visited_on::text`;
  for (const visit of visits) {
    await sql`insert into glow.charges (client_id, visit_id, service_id, recorded_on, amount_sum)
      values (${visit.client_id}, ${visit.id}, ${service.id}, ${visit.visited_on}, 1000000)`;
  }
  await sql`insert into glow.retention_templates(key,body) values
    ('care_repeat','{имя}, есть время: {окна}. Подберём?'),
    ('care_repeat_uz','{имя}, bo‘sh vaqt: {окна}. Qulaymi?')`;
  const appointments = await sql`insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at, created_at)
    values (${care.id}, ${service.id}, glow.business_date() + 1, '10:00', now() - interval '1 hour')
    returning id`;
  await sql`insert into glow.schedule_week (weekday, starts_at, ends_at)
    select day, '10:00'::time, '12:00'::time from generate_series(0, 6) day`;
  return { ...clock, care, campaign, referral, recent, visits, service: service.id, oldAppointment: appointments[0].id };
}

async function checkGrowthData(user, data) {
  await user.inCabinet(async sql => {
    await sql`insert into glow.retention_care_settings (service_id) values (${data.service})`;
    const steps = await sql`select client_id, kind from glow.retention_care_due(${data.today})`;
    assert.deepEqual(new Map(steps.map(row => [row.client_id, row.kind])), new Map([
      [data.care.id, "care_day_two"], [data.referral.id, "care_day_fourteen"], [data.recent.id, "care_repeat"],
    ]));
    assert.deepEqual((await sql`select client_id from glow.retention_campaign_candidates(${data.service}, 2, ${data.today})`)
      .map(row => row.client_id), [data.campaign.id]);
    await sql`insert into glow.retention_referrals (client_id, referrer_id)
      values (${data.campaign.id}, ${data.care.id}), (${data.referral.id}, ${data.campaign.id})`;
    assert.deepEqual((await sql`select * from glow.retention_referred(${data.care.id}) order by depth`).map(row => [row.client_id, row.depth]),
      [[data.campaign.id, 1], [data.referral.id, 2]]);
    assert.equal((await sql`select * from glow.retention_gold(${data.today})`).length, 1);
    const [touch] = await sql`insert into glow.retention_touches (client_id, template_key, channel, sent_at)
      values (${data.care.id}, 'repeat', 'telegram', now() - interval '2 hours') returning id`;
    await sql`insert into glow.retention_outcomes (client_id, touch_id, appointment_id)
      values (${data.care.id}, ${touch.id}, ${data.oldAppointment})`;
    const [booked] = await sql`select appointment_id, visit_id from glow.retention_touch_results(${data.today}) where touch_id = ${touch.id}`;
    assert.equal(booked.appointment_id, data.oldAppointment);
    assert.equal(booked.visit_id, null);
    const [visit] = await sql`insert into glow.visits (client_id, appointment_id, visited_on)
      values (${data.care.id}, ${data.oldAppointment}, glow.business_date() + 1) returning id`;
    await sql`insert into glow.charges (client_id, visit_id, service_id, recorded_on, amount_sum)
      values (${data.care.id}, ${visit.id}, ${data.service}, glow.business_date() + 1, 1000000),
        (${data.care.id}, ${visit.id}, ${data.service}, glow.business_date() + 1, -200000)`;
    const [completed] = await sql`select visit_id, revenue::text from glow.retention_touch_results(${data.tomorrow}) where touch_id = ${touch.id}`;
    assert.equal(completed.visit_id, visit.id);
    assert.equal(completed.revenue, "800000");
  });
}

async function checkGrowthBrowser(user, data) {
  if (process.env.RETENTION_GROWTH_ENABLED !== "1") return;
  const browser = await browserForTest();
  try {
    const context = await browser.newContext({ baseURL: base.href, viewport: { width: 375, height: 812 }, hasTouch: true });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await authenticate(page, user, false);
    // «Цепочки заботы» и «Кампании» — во вкладке «Забота» (перестройка K, круг 4); якорь открывает её.
    await page.goto("/cabinet/retention#retention-care");
    await page.getByRole("heading", { name: "Цепочки заботы" }).waitFor();
    const care = page.locator("#retention-care");
    await care.getByText(data.care.name, { exact: true }).waitFor();
    await care.getByText(data.recent.name, { exact: true }).waitFor();
    await care.getByText(data.recent.name, { exact: true }).locator("..").locator("..").getByRole("button", { name: "Написать" }).click();
    const sheet = page.getByRole("dialog");
    const message = sheet.getByRole("textbox", { name: "Текст сообщения" });
    assert.match(await message.inputValue(), /^Малика, есть время: \d+[^.]+ в \d{2}:\d{2} или \d+[^.]+ в \d{2}:\d{2}\. Подберём\?$/);
    await sheet.getByRole("button", {name:"O‘zbekcha"}).click();
    assert.match(await message.inputValue(), /^Малика, bo‘sh vaqt: \d+-\S+ soat \d{2}:\d{2} yoki \d+-\S+ soat \d{2}:\d{2}\. Qulaymi\?$/);
    await page.keyboard.press("Escape");
    await sheet.waitFor({ state: "hidden" });
    await page.locator("#retention-campaigns").getByText("Создать кампанию", { exact: true }).click();
    await page.getByLabel("Название кампании").fill("Вернуть после ухода");
    await page.getByLabel("Услуга", { exact: true }).selectOption(data.service);
    await page.getByRole("button", { name: "Собрать список" }).click();
    const campaign = page.locator("#retention-campaigns").getByText("Вернуть после ухода", { exact: true });
    await campaign.waitFor();
    await campaign.click();
    await page.locator("#retention-campaigns").getByText(data.campaign.name, { exact: true }).waitFor();
    await page.locator("#retention-campaigns").getByRole("button", { name: "Написать", exact: true }).click();
    const dest = sheet.getByRole("link", { name: "Открыть WhatsApp" });
    await dest.evaluate(el => el.addEventListener("click", event => event.preventDefault(), { once: true }));
    await dest.click();
    await sheet.getByRole("button", { name: "Отметить отправленным" }).click();
    await sheet.waitFor({ state: "hidden" });
    await page.locator("#retention-campaigns").getByText(/Написали 1/).waitFor();
    const [appt] = await user.inCabinet(sql => sql`insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at)
      values (${data.campaign.id}, ${data.service}, glow.business_date() + 2, '11:00') returning id`);
    await page.goto(`/cabinet/clients/${data.campaign.id}#retention-contact`);
    await page.getByText("Отметить результат", { exact: true }).click();
    await page.getByLabel("Запись после сообщения").selectOption(appt.id);
    await page.getByLabel("Ответила").check();
    await page.getByRole("button", { name: "Сохранить результат" }).click();
    await page.getByText("Записалась", { exact: true }).waitFor();
    // Карточка после перестройки (Ядро, 24.11): «Кто порекомендовал» — в «О клиенте» на вкладке «Обзор»; на телефоне блок свёрнут.
    await page.goto(`/cabinet/clients/${data.campaign.id}#profile`);
    if (await page.locator("#profile").getAttribute("open") === null && await page.locator("#profile > summary").isVisible())
      await page.locator("#profile > summary").click();
    // Рекомендации внутри «О клиенте» — своим тихим раскрытием (Ядро, после 01:00).
    if (await page.locator("#client-referrals").count() && await page.locator("#client-referrals").getAttribute("open") === null)
      await page.locator("#client-referrals > summary").click();
    await page.getByLabel("Кто порекомендовал").selectOption(data.referral.id);
    await page.getByRole("button", { name: "Сохранить рекомендацию" }).click();
    await page.getByText("Эта рекомендация замкнёт цепочку.", { exact: false }).waitFor();
    await page.goto("/cabinet/settings#care-settings");
    await page.locator("#care-settings").getByText("Уход из теста", { exact: true }).click();
    await page.getByLabel("Уточнить результат").uncheck();
    await page.getByRole("button", { name: "Сохранить цепочку" }).click();
    await page.getByText("Цепочка сохранена", { exact: true }).waitFor();
    await page.goto("/cabinet/retention");
    assert.equal(await page.locator("#retention-care").getByText(data.referral.name, { exact: true }).count(), 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
}

await withTestCabinet("retention-growth", async user => {
  const data = await user.inCabinet(seedGrowth);
  await checkGrowthData(user, data);
  await checkGrowthBrowser(user, data);
});
console.log("Возврат Б: цепочки, кампании, связи с визитом и выручкой, рекомендации и золотые клиентки.");

const token = () => randomBytes(32).toString("hex");
const digest = value => createHash("sha256").update(value).digest("hex");

async function seedPublic(sql) {
  await sql`update glow.profiles set owner_name = 'Ойдин'`;
  const [client] = await sql`insert into glow.clients (name, phone, notes, contraindications)
    values ('Закрытое Тестовое Имя', ${phone}, 'Закрытая тестовая заметка', 'Закрытое противопоказание') returning id`;
  const appointments = await sql`insert into glow.appointments (client_id, scheduled_on, scheduled_at)
    values (${client.id}, glow.business_date() + 1, '11:00'), (${client.id}, glow.business_date() - 1, '09:00'),
      (${client.id}, glow.business_date() + 2, '11:00')
    returning id, scheduled_on::text, scheduled_at::text`;
  const [future, past, expired] = appointments;
  const [visit] = await sql`insert into glow.visits (client_id, appointment_id, visited_on)
    values (${client.id}, ${past.id}, glow.business_date() - 1) returning id`;
  return { clientId: client.id, future, past, expired, visitId: visit.id };
}

async function makePublicCase(user, data) {
  const bookingToken = token(), reviewToken = token(), expiredToken = token();
  await user.inCabinet(async sql => {
    await sql`insert into glow.retention_public_links
      (client_id, appointment_id, kind, token_hash, expires_at, scheduled_on, scheduled_at)
      values (${data.clientId}, ${data.future.id}, 'booking', ${digest(bookingToken)}, now() + interval '1 hour',
        ${data.future.scheduled_on}, ${data.future.scheduled_at})`;
    await sql`insert into glow.retention_public_links (client_id, appointment_id, visit_id, kind, token_hash, expires_at)
      values (${data.clientId}, ${data.past.id}, ${data.visitId}, 'review', ${digest(reviewToken)}, now() + interval '1 hour')`;
    await sql`insert into glow.retention_public_links
      (client_id, appointment_id, kind, token_hash, issued_at, expires_at, scheduled_on, scheduled_at)
      values (${data.clientId}, ${data.expired.id}, 'booking', ${digest(expiredToken)}, now() - interval '2 hours',
        now() - interval '1 hour', ${data.expired.scheduled_on}, ${data.expired.scheduled_at})`;
  });
  return { bookingToken, reviewToken, expiredToken };
}

async function checkPublic(user, data, links) {
  const browser = await browserForTest();
  try {
    const anonContext = await browser.newContext({ baseURL: base.href, viewport: { width: 375, height: 812 }, hasTouch: true });
    let anon = await anonContext.newPage();
    const enabled = process.env.RETENTION_PUBLIC_ENABLED === "1";
    for (const [path, expectStatus] of [
      [`/booking/${links.bookingToken}`, enabled ? 200 : 404],
      [`/review/${links.reviewToken}`, enabled ? 200 : 404],
      [`/booking/${links.expiredToken}`, 404],
      [`/review/${links.bookingToken}`, 404],
    ]) {
      const response = await anon.goto(path);
      assert.equal(response.status(), expectStatus);
    }
    if (!enabled) return;

    const context = await browser.newContext({ baseURL: base.href });
    const page = await context.newPage();
    await authenticate(page, user, false);
    await page.goto(`/cabinet/appointments/${data.future.id}`);
    const bookingTools = page.getByRole("region", { name: "Карточка записи по ссылке" });
    await bookingTools.getByRole("textbox", { name: "Адрес кабинета" }).fill("Учебный адрес, Ташкент");
    await bookingTools.getByRole("textbox", { name: "Памятка для клиентки" }).fill("Приходите за пять минут.");
    await bookingTools.getByRole("button", { name: "Создать ссылку" }).click();
    const bookingLink = bookingTools.getByRole("link", { name: "Открыть ссылку" });
    await bookingLink.waitFor();
    const bookingPath = await bookingLink.getAttribute("href");
    assert.match(bookingPath, /^\/booking\/[0-9a-f]{64}$/);
    assert.equal((await anon.goto(`/booking/${links.bookingToken}`)).status(), 404);
    assert.equal((await anon.goto(bookingPath)).status(), 200);
    assert.equal(await anon.locator('meta[name="referrer"]').getAttribute("content"), "no-referrer");
    assert.match(await anon.locator('meta[name="robots"]').getAttribute("content"), /noindex/);
    await anon.getByText("Учебный адрес, Ташкент", { exact: true }).waitFor();
    await anon.getByText("Приходите за пять минут.", { exact: true }).waitFor();
    assert.equal(await anon.getByText(/Закрытое|Закрытая|998/).count(), 0);
    const calendar = await anon.getByRole("link", { name: "Добавить в календарь" }).getAttribute("href");
    assert.match(decodeURIComponent(calendar), /DTSTART:\d{8}T060000Z/);
    assert.doesNotMatch(decodeURIComponent(calendar), /Учебный адрес|Телефон|Закрытое/);
    assert.match(await anon.getByRole("link", { name: "Открыть в 2GIS" }).getAttribute("href"), /^https:\/\/2gis\.uz\//);

    await page.goto(`/cabinet/appointments/${data.past.id}`);
    const reviewTools = page.getByRole("region", { name: "Отзыв по ссылке" });
    await reviewTools.getByRole("button", { name: "Создать ссылку" }).click();
    const reviewLink = reviewTools.getByRole("link", { name: "Открыть ссылку" });
    await reviewLink.waitFor();
    const reviewPath = await reviewLink.getAttribute("href");
    if (process.env.RETENTION_LAYOUT === "1") {
      const result = execFileSync(process.execPath, ["tests/n2-layout.mjs"], {
        cwd: new URL("..", import.meta.url), encoding: "utf8",
        env: { ...process.env, N2_LAYOUT_CABINET: "0", N2_LAYOUT_PATHS: bookingPath + "," + reviewPath },
      });
      console.log(result.trim());
    }
    for (const width of [375, 440, 768, 1440]) {
      if (width === 1440) {
        const desktop = await browser.newContext({ baseURL: base.href, viewport: { width, height: 900 } });
        anon = await desktop.newPage();
        await anon.goto(bookingPath);
      } else {
        await anon.setViewportSize({ width, height: 812 });
      }
      for (const theme of ["light", "dark"]) {
        await anon.evaluate(value => localStorage.setItem("glow-theme", value), theme);
        for (const [part, href] of [["public-booking", bookingPath], ["public-review", reviewPath]]) {
          assert.equal((await anon.goto(href)).status(), 200);
          await anon.locator(`html[data-theme="${theme}"]`).waitFor();
          assert.ok(await anon.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${part} ${width} ${theme}`);
          await screenshot(anon, part, width, theme);
        }
      }
    }
    await anon.getByLabel("Оценка", { exact: true }).selectOption("5");
    await anon.getByLabel("Комментарий", { exact: true }).fill("Тестовый отзыв.");
    await anon.getByRole("button", { name: "Оставить отзыв" }).click();
    await anon.getByText("Спасибо за отзыв", { exact: true }).waitFor();
    await anon.reload();
    assert.equal(await anon.getByRole("button", { name: "Оставить отзыв" }).count(), 0);
    assert.equal(await anon.getByText("Тестовый отзыв.", { exact: true }).count(), 0);
    const [review] = await user.inCabinet(sql => sql`select rating, body from glow.retention_reviews where visit_id = ${data.visitId}`);
    assert.deepEqual(review, { rating: 5, body: "Тестовый отзыв." });
    await page.reload();
    await reviewTools.getByText("Оценка 5 из 5", { exact: true }).waitFor();

    await anon.goto(bookingPath);
    await anon.getByRole("button", { name: "Подтверждаю" }).click();
    await anon.getByText("Запись подтверждена", { exact: true }).first().waitFor();
    await anon.reload();
    assert.equal(await anon.getByRole("button", { name: "Подтверждаю" }).count(), 0);
    const [booking] = await user.inCabinet(sql => sql`select confirmed_at from glow.appointments where id = ${data.future.id}`);
    assert.ok(booking.confirmed_at);
    await page.goto(`/cabinet/appointments/${data.future.id}`);
    await bookingTools.getByRole("button", { name: "Отозвать ссылку" }).click();
    await page.getByText("Ссылка отозвана", { exact: true }).waitFor();
    const [revoked] = await user.inCabinet(sql => sql`select revoked_at from glow.retention_public_links
      where token_hash = ${digest(bookingPath.split("/").at(-1))}`);
    assert.ok(revoked.revoked_at);
    assert.equal((await anon.goto(bookingPath)).status(), 404);
    await bookingTools.getByRole("button", { name: "Создать ссылку" }).click();
    await bookingLink.waitFor();
    const newPath = await bookingLink.getAttribute("href");
    assert.notEqual(newPath, bookingPath);
    assert.equal((await anon.goto(newPath)).status(), 200);
    await user.inCabinet(async sql => {
      await sql`update glow.appointments set scheduled_at = '12:00' where id = ${data.future.id}`;
      await sql`update glow.appointments set scheduled_at = '11:00' where id = ${data.future.id}`;
    });
    assert.equal((await anon.goto(newPath)).status(), 404);
  } finally { await browser.close(); }
}

await withTestCabinet("retention-public", async user => {
  const data = await user.inCabinet(seedPublic);
  const links = await makePublicCase(user, data);
  await withTestCabinet("retention-public-other", other => other.inCabinet(async sql => {
    assert.deepEqual([...(await sql`select id from glow.retention_public_links`)], []);
    assert.deepEqual([...(await sql`select body from glow.retention_reviews`)], []);
  }));
  await checkPublic(user, data, links);
});
console.log("Возврат В: узбекские шаблоны и изоляция ссылок. Публичные HTTP-сценарии проверены по установленным флажкам.");
