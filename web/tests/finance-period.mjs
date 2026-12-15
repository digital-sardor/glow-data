import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";
// «Финансы»: период и сравнение (D-028). Проверяет на демо-кабинете (D-056, привязан к дате загрузки):
// итоги любых отрезков против выгрузки генератора, сравнение равной и разной длины, окно выбора и календарь,
// ошибки ввода, закрытое будущее, адрес страницы. Отчёт только читает — денежные записи не создаются.
import assert from "node:assert/strict";
import { openTestPage, authenticate, browserForTest, checkAmounts, checkMobile, query } from "./local.mjs";

const sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const inRange = (x, from, to) => x.date >= from && x.date <= to;
const days = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
const datePart = (key, day) => key + "-" + String(day).padStart(2, "0");
const deltaText = (now, before) => {
  if (before === 0) return "было 0";
  if (Math.abs(before) < Math.abs(now) * 0.05) return "было ";
  if (before > 0 && now > 2 * before) {
    const ratio = Math.round(now / before * 10) / 10;
    const inflect = !Number.isInteger(ratio) || ([2, 3, 4].includes(ratio % 10) && ![12, 13, 14].includes(ratio % 100));
    return `в ${ratio.toLocaleString("ru-RU")} ${inflect ? "раза" : "раз"}`;
  }
  const value = Math.round(((now - before) / Math.abs(before)) * 100);
  return `${value > 0 ? "+" : value < 0 ? "−" : ""}${Math.abs(value)} %`;
};

await withDemoCabinet("finance-period", checkReport);

async function checkReport({ email, password }, _id, { data: cab, summary }) {
  const revenue = (from, to) => sum(cab.accruals.filter(a => inRange(a, from, to)), a => a.amount);
  const cash = (from, to) => sum(cab.payments.filter(p => inRange(p, from, to)), p => p.type === "in" ? p.amount : -p.amount);
  const last = summary.months.at(-2), previous = summary.months.at(-3);
  const a = last.from, b = datePart(last.key, 20), c = datePart(previous.key, 20), d = previous.to;
  const last5 = datePart(last.key, 5), last11 = datePart(last.key, 11);
  const previous14 = datePart(previous.key, 14);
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
    await openTestPage(page, `/cabinet/finances?p=custom&from=${a}&to=${datePart(last.key, 23)}&cmp=month`);
    await page.getByTestId("compare-line").filter({ hasText: /^Сравнение с 1–23 / }).waitFor();
    const equalChange = deltaText(revenue(a, datePart(last.key, 23)), revenue(previous.from, datePart(previous.key, 23)));
    assert.ok((await page.getByTestId("revenue-delta").innerText()).includes(equalChange));
    assert.doesNotMatch(await page.getByTestId("revenue-delta").innerText(), /в день/);
    await checkMobile(page, "finance-compare-equal-440");

    // 3. Разная длина: 1–20 ноября к 20–31 октября — главное в среднем за день, сумма со знаком «≠ длина».
    await openTestPage(page, `/cabinet/finances?p=custom&from=${a}&to=${b}&cmp=custom&cfrom=${c}&cto=${d}`);
    await page.getByTestId("compare-line").filter({ hasText: new RegExp(`отрезки разной длины: 20 дней и ${days(c, d)} д`) }).waitFor();
    const perDay = deltaText(revenue(a, b) / days(a, b), revenue(c, d) / days(c, d));
    const total = deltaText(revenue(a, b), revenue(c, d));
    const revenueChange = (await page.getByTestId("revenue-delta").innerText()).replace(/\s+/g, " ");
    assert.ok(revenueChange.includes(perDay + " в день"), `Выручка по дням: ожидалось ${perDay}, на экране ${revenueChange}`);
    await page.locator(".kpi", { has: page.getByTestId("revenue") }).getByText(`За весь период ${total}`).waitFor();
    const cashPerDay = deltaText(cash(a, b) / days(a, b), cash(c, d) / days(c, d));
    assert.ok((await page.getByTestId("cash-delta").innerText()).replace(/\s+/g, " ").includes(cashPerDay + " в день"));
    await checkAmounts(page, { revenue: revenue(a, b), cash: cash(a, b) });

    // 4. Окно выбора: готовый период и «Год назад» — выбор пишется в адрес словом.
    await openTestPage(page, "/cabinet/finances?p=this-month");
    await page.getByRole("button", { name: /Изменить период/ }).click();
    const sheet = page.getByRole("dialog", { name: "Период и сравнение" });
    await sheet.getByRole("button", { name: "Прошлый месяц" }).click();
    const year = sheet.getByRole("radio", { name: "Год назад" });
    await year.click();
    await year.press("ArrowRight");
    assert.equal(await year.getAttribute("aria-checked"), "false");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await year.getAttribute("aria-checked"), "true");
    await sheet.getByRole("button", { name: "Применить" }).click();
    await page.waitForURL(url => url.searchParams.get("p") === "last-month" && url.searchParams.get("cmp") === "year");
    await checkAmounts(page, { revenue: last.revenue, cash: last.cash });
    await page.getByTestId("compare-line").filter({ hasText: String(Number(last.year) - 1) }).waitFor();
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
    await sheet.getByRole("button", { name: "Месяц назад" }).click();
    await sheet.locator(`[data-day="${last5}"]`).click();
    await sheet.locator(`[data-day="${last11}"]`).click();
    await sheet.getByRole("radio", { name: "Свой отрезок" }).click();
    await sheet.getByLabel("Сравнить с").fill(previous.from);
    await sheet.getByLabel("Сравнить по").fill(previous14);
    await sheet.getByText("Отрезки разной длины: 7 дней и 14 дней").waitFor();
    await sheet.getByRole("button", { name: "Применить" }).click();
    await page.waitForURL(url => url.searchParams.get("from") === last5 && url.searchParams.get("to") === last11
      && url.searchParams.get("cmp") === "custom" && url.searchParams.get("cfrom") === previous.from && url.searchParams.get("cto") === previous14);
    await checkAmounts(page, { revenue: revenue(last5, last11) });

    // 6. Ошибка ввода: «по» раньше «с» — понятный текст, «Применить» выключена.
    await page.getByRole("button", { name: /Изменить период/ }).click();
    await page.setViewportSize({width:320,height:640});
    const start = sheet.getByLabel("Период с");
    await start.fill("31.02.2026");
    assert.equal(await start.getAttribute("aria-invalid"), "true");
    await start.fill(datePart(last.key, 15));
    await start.blur();
    assert.match(await start.inputValue(), /^15\.\d{2}\.\d{4}$/);
    assert.ok(await start.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await sheet.getByLabel("Период по").fill(datePart(last.key, 10));
    await sheet.getByRole("alert").filter({ hasText: "Дата «по» раньше даты «с»" }).waitFor();
    assert.equal(await sheet.getByRole("button", { name: "Применить" }).isDisabled(), true);
    await sheet.getByRole("button", { name: "Отмена" }).click();

    await page.setViewportSize({width:440,height:956});
    // 7. Шаг графика и сдвиг стрелкой: адрес хранит шаг, стрелка двигает период на его длину.
    await openTestPage(page, `/cabinet/finances?p=custom&from=${previous.from}&to=${cab.meta.today}&cmp=prev`);
    await page.getByRole("link", { name: "Дни" }).click();
    await page.waitForURL(url => url.searchParams.get("step") === "day");
    await page.getByRole("link", { name: "Месяцы" }).click();
    await page.waitForURL(url => url.searchParams.get("step") === "month");
    await openTestPage(page, "/cabinet/finances?p=last-month");
    await page.getByRole("link", { name: "Предыдущий период" }).click();
    await page.waitForURL(url => url.searchParams.get("from") === previous.from && url.searchParams.get("to") === previous.to);
    await checkAmounts(page, { revenue: previous.revenue });

    // 8. Неверный адрес — понятная ошибка, а не падение.
    await openTestPage(page, `/cabinet/finances?p=custom&from=${b}&to=${a}`);
    await page.getByText("Дата «по» раньше даты «с». Поменяйте их местами.").waitFor();

    assert.deepEqual(errors, []);
    console.log("PASS: «Финансы» — итоги против генератора, сравнение равной и разной длины, окно выбора, календарь, ошибки, шаг и сдвиг.");
  } finally {
    await browser.close();
  }
}
