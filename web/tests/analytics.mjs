import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";
// «Аналитика» (D-035). На демо-кабинете (D-029) числа блоков «Месяцы», «Цены» и «Часть месяца» сверяются
// с независимым пересчётом по docs/demo-data/demo-cabinet.json. Изоляция: новый кабинет не видит чужих цифр
// и получает пустую карточку. Отчёт только читает — записи не создаются (кроме тестового кабинета, он удаляется).
import assert from "node:assert/strict";
import { authenticate, browserForTest, checkMobile, cleanCabinet, credentials, mobileContext, query } from "./local.mjs";

await withDemoCabinet("analytics", checkReport);

async function checkReport({ email, password }, _id, { data: cab }) {
  // Пересчёт по выгрузке генератора. Период по умолчанию — 12 месяцев: с 1-го числа 11 месяцев назад по «сегодня».
  const today = cab.meta.today;
  const from = (() => { const d = new Date(today.slice(0, 7) + "-01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() - 11); return d.toISOString().slice(0, 10); })();
  const visits = cab.visits.filter(v => v.date >= from && v.date <= today);
  const price = new Map();
  for (const a of cab.accruals) if (a.visitId) price.set(a.visitId, (price.get(a.visitId) ?? 0) + a.amount);
  const priceOf = v => price.get(v.id) ?? 0;
  const plain = text => text.replace(/\s/g, "");
  const money = n => plain(`${n.toLocaleString("ru-RU")} сум`);

  // Ступени цен: трети цен визитов периода (то же правило, что в lib/analytics.ts).
  const sorted = visits.map(priceOf).filter(p => p > 0).sort((a, b) => a - b);
  const at = part => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(part * sorted.length) - 1))];
  const low = at(1 / 3), high = at(2 / 3);
  const tierOf = p => p <= low ? 0 : p > high ? 2 : 1;

  const months = [];
  for (let m = from.slice(0, 7); m <= today.slice(0, 7);) {
    months.push(m);
    const d = new Date(m + "-01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + 1); m = d.toISOString().slice(0, 7);
  }
  const monthRows = months.map(month => {
    const own = visits.filter(v => v.date.startsWith(month));
    const tiers = [0, 0, 0];
    for (const v of own) if (priceOf(v) > 0) tiers[tierOf(priceOf(v))]++;
    return {
      month, visits: own.length, clients: new Set(own.map(v => v.clientId)).size, tiers,
      revenue: cab.accruals.filter(a => a.date.startsWith(month) && a.date >= from && a.date <= today).reduce((n, a) => n + a.amount, 0),
      check: own.length ? Math.round(own.reduce((n, v) => n + priceOf(v), 0) / own.length) : null,
    };
  });
  const dom = v => Number(v.date.slice(8));
  const decades = [["1–10", n => n <= 10], ["11–20", n => n > 10 && n <= 20], ["21–31", n => n > 20], ["1–15", n => n <= 15], ["16–31", n => n > 15]]
    .map(([label, test]) => ({ label, visits: visits.filter(v => test(dom(v))).length }));
  const first = visits.filter(v => dom(v) <= 15).length;
  const browser = await browserForTest();
  const fresh = credentials("analytics");
  try {
    const context = await mobileContext(browser);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await authenticate(page, { email, password }, false);

    // Пункт меню и период по умолчанию.
    await page.locator("nav.nav").getByRole("link", { name: "Аналитика" }).click();
    await page.waitForURL("**/cabinet/analytics");
    await page.getByRole("heading", { name: "Аналитика", exact: true }).waitFor();
    await page.getByRole("button", { name: /Изменить период/ }).filter({ hasText: "12 месяцев" }).waitFor();
    await page.getByRole("tab", { name: "Месяцы" }).waitFor();
    await checkMobile(page, "analytics-440");

    // Главное: клиентов и визитов за период.
    const answers = page.getByRole("definition").first();
    assert.equal(plain(await answers.locator(".an-big").textContent()), String(new Set(visits.map(v => v.clientId)).size));

    const revenue = page.locator(".an-answer").nth(1);
    assert.equal(plain(await revenue.locator(".fit-full").textContent()), money(monthRows.reduce((n,row)=>n+row.revenue,0)));
    assert.equal(plain(await revenue.locator(".nowrap").textContent()), money(Math.round(visits.reduce((n,v)=>n+priceOf(v),0)/visits.length)));
    assert.equal(await page.locator("#panel-prices .chart-stage").count(),0,"Скрытая вкладка не строит графики до первого выбора");

    // 1. Месяцы — таблица.
    const monthsPanel = page.locator("#panel-months");
    await monthsPanel.getByRole("button", { name: "Таблица" }).click();
    for (const row of monthRows) {
      const cells = (await monthsPanel.locator(`tr[data-month="${row.month}"] td`).allTextContents()).map(plain);
      assert.equal(cells[1], String(row.clients), `клиентов ${row.month}`);
      assert.equal(cells[3], String(row.visits), `визитов ${row.month}`);
      assert.equal(cells[4], money(row.revenue), `выручка ${row.month}`);
      assert.equal(cells[6], row.check === null ? "—" : money(row.check), `средний чек ${row.month}`);
    }

    // 2. Цены — границы ступеней и доли по месяцам.
    await page.getByRole("tab", { name: "Цены" }).click();
    const pricesPanel = page.locator("#panel-prices");
    const description = plain(await pricesPanel.locator(".card-desc").textContent());
    assert.ok(description.includes(money(low)) && description.includes(money(high)), `ступени ${low}/${high}: ${description}`);
    await pricesPanel.getByRole("button", { name: "Таблица" }).click();
    for (const row of monthRows) {
      const cells = (await pricesPanel.locator(`tr[data-month="${row.month}"] td`).allTextContents()).map(plain);
      assert.deepEqual(cells.slice(3).map(cell => Number(cell.split("·")[0])), row.tiers, `ступени ${row.month}`);
    }

    // 3. Часть месяца — декады, половины и карточка гипотезы.
    await page.getByRole("tab", { name: "Дни месяца" }).click();
    const partPanel = page.locator("#panel-month-part");
    await partPanel.getByRole("button", { name: "Таблица" }).click();
    for (const row of decades) {
      const cells = (await partPanel.locator(`tr[data-part="${row.label}"] td`).allTextContents()).map(plain);
      assert.equal(cells[1], String(row.visits), `визитов ${row.label}`);
    }
    const verdict = plain(await partPanel.locator(".an-verdict").textContent());
    assert.ok(verdict.includes(plain(`(${first} из ${visits.length})`)), "доля первой половины с базой");
    assert.match(verdict, /Подтверждается|Непод­тверждается|Неподтверждается|Наоборот|Данныхмало/);

    // Остальные вкладки открываются без ошибок; переключение периода ведёт в «Аналитику», а не в «Финансы».
    for (const tab of ["Часы", "Клиенты", "Услуги"]) await page.getByRole("tab", { name: tab }).click();
    await page.getByRole("link", { name: "Предыдущий период" }).click();
    await page.waitForURL(url => url.pathname === "/cabinet/analytics" && url.searchParams.get("p") === "custom");
    assert.deepEqual(errors, []);
    await context.close();

    // Изоляция: новый кабинет не видит цифр демо-кабинета — только пустую карточку.
    const other = await mobileContext(browser);
    const otherPage = await other.newPage();
    await authenticate(otherPage, fresh);
    await otherPage.goto("/cabinet/analytics");
    await otherPage.getByText("Аналитика появится после первых приёмов").waitFor();
    assert.equal(await otherPage.locator(".an-answers, #panel-months").count(), 0, "в пустом кабинете нет чужих цифр");
    await checkMobile(otherPage, "analytics-empty-440");
    await other.close();
  } finally {
    await browser.close();
    await cleanCabinet(fresh.email);
  }
  console.log(`PASS: «Аналитика» — месяцы, ступени цен (${low.toLocaleString("ru-RU")} / ${high.toLocaleString("ru-RU")}) и часть месяца (${first} из ${visits.length} в 1–15) сходятся с генератором; пустой кабинет не видит чужих цифр.`);
}
