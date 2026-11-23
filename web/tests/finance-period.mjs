// «Финансы»: период и сравнение (D-028). Проверяет на демо-кабинете (D-029, обрезан по 23.11.2026):
// итоги любых отрезков против выгрузки генератора, сравнение равной и разной длины, окно выбора и календарь,
// ошибки ввода, закрытое будущее, адрес страницы. Отчёт только читает — денежные записи не создаются.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { openTestPage, authenticate, browserForTest, checkAmounts, checkMobile, query } from "./local.mjs";

const cab = JSON.parse(await readFile(new URL("../../docs/demo-data/demo-cabinet.json", import.meta.url), "utf8"));
const summary = JSON.parse(await readFile(new URL("../../docs/demo-data/demo-summary.json", import.meta.url), "utf8"));
const email = process.env.DEMO_CABINET_EMAIL, password = process.env.DEMO_CABINET_PASSWORD;
// Период запоминается в кабинете (D-043): кто-то мог открыть демо с другим периодом — для проверки «по умолчанию» сбрасываем.
if (email) query(`delete from glow.cabinet_prefs where key like 'period:%' and cabinet_id = (select cabinet_id from glow.accounts where email = '${email.replace(/'/g, "")}');`);
assert.ok(email && password, "Нужен загруженный демо-кабинет: npm run demo:cabinet");

const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const inRange = (x, from, to) => x.date >= from && x.date <= to;
const revenue = (from, to) => sum(cab.accruals.filter(a => inRange(a, from, to)), a => a.amount);
const cash = (from, to) => sum(cab.payments.filter(p => inRange(p, from, to)), p => p.type === "in" ? p.amount : -p.amount);
const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
const pct = (now, before) => Math.round(((now - before) / Math.abs(before)) * 100);
const deltaText = value => `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)} %`;

const browser = await browserForTest();
try {
  const context = await browser.newContext({ baseURL: (process.env.TEST_BASE_URL || "http://127.0.0.1:3000"),
    viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true, locale: "ru-RU", timezoneId: "Asia/Tashkent" });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await authenticate(page, { email, password }, false);

  // 0. Меню профиля (D-026): тема меняется сразу и запоминается; «Выйти» в нижней панели больше нет.
  assert.equal(await page.locator("nav.nav").getByRole("button", { name: "Выйти" }).count(), 0);
  await page.getByRole("button", { name: "Профиль и настройки" }).filter({ visible: true }).first().click();
  const profile = page.getByRole("dialog", { name: "Профиль" });
  await profile.getByText(email).waitFor();
  await profile.getByRole("radio", { name: "Тёмная" }).click();
  assert.equal(await page.evaluate(() => [document.documentElement.dataset.theme, localStorage.getItem("glow-theme")].join()), "dark,dark");
  await profile.getByRole("radio", { name: "Авто" }).click();
  assert.equal(await page.evaluate(() => localStorage.getItem("glow-theme")), "system");
  await profile.getByRole("radio", { name: "Светлая" }).click();
  assert.equal(await page.evaluate(() => document.documentElement.dataset.theme), "light");
  await profile.getByRole("link", { name: /Первые шаги/ }).waitFor();
  await page.keyboard.press("Escape");

  // 1. Итоги месяцев и года — как у генератора.
  for (const month of summary.months.slice(-3)) {
    const to = month.to < cab.meta.today ? month.to : cab.meta.today;
    await openTestPage(page, `/cabinet/finances?p=custom&from=${month.from}&to=${to}&cmp=off`);
    await checkAmounts(page, { receipts: month.cashIn, refunds: month.refunds, cash: month.cash, revenue: month.revenue,
      costs: month.cogs, "after-costs": month.margin, "period-advance": month.advancesEnd, "period-debt": month.debtsEnd });
    assert.equal(await page.getByTestId("compare-line").textContent(), "Сравнение выключено");
    assert.equal(await page.getByTestId("revenue-delta").count(), 0, "без сравнения плитки без процентов");
  }
  await openTestPage(page, `/cabinet/finances?p=custom&from=${summary.year.from}&to=${cab.meta.today}&cmp=off`);
  await checkAmounts(page, { cash: summary.year.cash, revenue: summary.year.revenue, "period-advance": summary.year.advancesEnd, "period-debt": summary.year.debtsEnd });

  // 2. Равная длина: 1–23 ноября к тем же дням октября.
  await openTestPage(page, "/cabinet/finances?p=custom&from=2026-11-01&to=2026-11-23&cmp=month");
  await page.getByTestId("compare-line").filter({ hasText: /^Сравнение с 1–23 октября$/ }).waitFor();
  const eqDelta = pct(revenue("2026-11-01", "2026-11-23"), revenue("2026-10-01", "2026-10-23"));
  assert.match(await page.getByTestId("revenue-delta").innerText(), new RegExp(deltaText(eqDelta).replace("+", "\\+")));
  assert.doesNotMatch(await page.getByTestId("revenue-delta").innerText(), /в день/);
  await checkMobile(page, "finance-compare-equal-440");

  // 3. Разная длина: 1–20 ноября к 20–31 октября — главное в среднем за день, сумма со знаком «≠ длина».
  const [a, b, c, d] = ["2026-11-01", "2026-11-20", "2026-10-20", "2026-10-31"];
  await openTestPage(page, `/cabinet/finances?p=custom&from=${a}&to=${b}&cmp=custom&cfrom=${c}&cto=${d}`);
  await page.getByTestId("compare-line").filter({ hasText: "отрезки разной длины: 20 дней и 12 дней" }).waitFor();
  const perDay = pct(revenue(a, b) / days(a, b), revenue(c, d) / days(c, d));
  const total = pct(revenue(a, b), revenue(c, d));
  const revenueTile = page.getByTestId("revenue-delta");
  assert.match(await revenueTile.innerText(), new RegExp(`${deltaText(perDay).replace("+", "\\+")}\\s*в день`));
  await page.locator(".kpi", { has: page.getByTestId("revenue") }).getByText(`в сумме ${deltaText(total)} · ≠ длина`).waitFor();
  const cashPerDay = pct(cash(a, b) / days(a, b), cash(c, d) / days(c, d));
  assert.match(await page.getByTestId("cash-delta").innerText(), new RegExp(`${deltaText(cashPerDay).replace("+", "\\+")}\\s*в день`));
  await checkAmounts(page, { revenue: revenue(a, b), cash: cash(a, b) });

  // 4. Окно выбора: готовый период и «Год назад» — выбор пишется в адрес словом.
  await openTestPage(page, "/cabinet/finances?p=this-month");
  await page.getByRole("button", { name: /Изменить период/ }).click();
  const sheet = page.getByRole("dialog", { name: "Период и сравнение" });
  await sheet.getByRole("button", { name: "Прошлый месяц" }).click();
  await sheet.getByRole("radio", { name: "Год назад" }).click();
  await sheet.getByRole("button", { name: "Применить" }).click();
  await page.waitForURL(url => url.searchParams.get("p") === "last-month" && url.searchParams.get("cmp") === "year");
  const october = summary.months.find(m => m.key === "2026-10");
  await checkAmounts(page, { revenue: october.revenue, cash: october.cash });
  await page.getByTestId("compare-line").filter({ hasText: /1–31 октября 2025/ }).waitFor();
  // Запоминание: голый адрес из меню открывает последний выбор на этом устройстве.
  await openTestPage(page, "/cabinet/finances");
  await page.waitForURL(url => url.searchParams.get("p") === "last-month" && url.searchParams.get("cmp") === "year");

  // 5. Календарь: свои даты кликами и свой отрезок сравнения другой длины; будущее закрыто.
  await page.getByRole("button", { name: /Изменить период/ }).click();
  await sheet.getByRole("button", { name: "Свои даты" }).click();
  await sheet.getByRole("button", { name: "Месяц вперёд" }).click();
  const tomorrow = query("select (glow.business_date() + 1)::text");
  const futureDay = sheet.locator(`[data-day="${tomorrow}"]`);
  if (await futureDay.count()) assert.equal(await futureDay.isDisabled(), true, "завтрашний день не нажимается");
  else {
    // В последний день месяца завтрашняя дата в следующей сетке; переход к будущему месяцу закрыт.
    assert.equal(await sheet.getByRole("button", { name: "Месяц вперёд" }).isDisabled(), true);
  }
  await sheet.locator('[data-day="2026-11-05"]').click();
  await sheet.locator('[data-day="2026-11-11"]').click();
  await sheet.getByRole("radio", { name: "Свой отрезок" }).click();
  await sheet.getByLabel("Сравнить с").fill("2026-10-01");
  await sheet.getByLabel("Сравнить по").fill("2026-10-14");
  await sheet.getByText("Отрезки разной длины: 7 дней и 14 дней").waitFor();
  await sheet.getByRole("button", { name: "Применить" }).click();
  await page.waitForURL(url => url.searchParams.get("from") === "2026-11-05" && url.searchParams.get("to") === "2026-11-11"
    && url.searchParams.get("cmp") === "custom" && url.searchParams.get("cfrom") === "2026-10-01" && url.searchParams.get("cto") === "2026-10-14");
  await checkAmounts(page, { revenue: revenue("2026-11-05", "2026-11-11") });

  // 6. Ошибка ввода: «по» раньше «с» — понятный текст, «Применить» выключена.
  await page.getByRole("button", { name: /Изменить период/ }).click();
  await sheet.getByLabel("Период с").fill("2026-11-15");
  await sheet.getByLabel("Период по").fill("2026-11-10");
  await sheet.getByRole("alert").filter({ hasText: "Дата «по» раньше даты «с»" }).waitFor();
  assert.equal(await sheet.getByRole("button", { name: "Применить" }).isDisabled(), true);
  await sheet.getByRole("button", { name: "Отмена" }).click();

  // 7. Шаг графика и сдвиг стрелкой: адрес хранит шаг, стрелка двигает период на его длину.
  await openTestPage(page, "/cabinet/finances?p=custom&from=2026-09-01&to=2026-11-23&cmp=prev");
  await page.getByRole("link", { name: "Дни" }).click();
  await page.waitForURL(url => url.searchParams.get("step") === "day");
  await page.getByRole("link", { name: "Месяцы" }).click();
  await page.waitForURL(url => url.searchParams.get("step") === "month");
  await openTestPage(page, "/cabinet/finances?p=last-month");
  await page.getByRole("link", { name: "Предыдущий период" }).click();
  await page.waitForURL(url => url.searchParams.get("from") === "2026-09-01" && url.searchParams.get("to") === "2026-09-30");
  await checkAmounts(page, { revenue: summary.months.find(m => m.key === "2026-09").revenue });

  // 8. Неверный адрес — понятная ошибка, а не падение.
  await openTestPage(page, "/cabinet/finances?p=custom&from=2026-11-20&to=2026-11-01");
  await page.getByText("Дата «по» раньше даты «с». Поменяйте их местами.").waitFor();

  assert.deepEqual(errors, []);
  console.log("PASS: «Финансы» — итоги против генератора, сравнение равной и разной длины, окно выбора, календарь, ошибки, шаг и сдвиг.");
} finally {
  await browser.close();
}
