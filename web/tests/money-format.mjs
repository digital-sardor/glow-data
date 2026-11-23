// Формат сумм (D-037 и слово владельца 23.11): короткая форма — 1 или 3 цифры после запятой, двух не бывает;
// в плитках сумма целиком, если помещается. Часть 1 — правило модуля, часть 2 — экраны демо-кабинета на 375 и 1440.
import assert from "node:assert/strict";
import { browserForTest, base, query } from "./local.mjs";
import { compactMoney, inUnit, fullNumber, roundedMoney } from "../lib/money-format.ts";

/* ---------- 1. Правило ---------- */
const cases = [
  [33_700_000, "33,7 млн"], [36_450_000, "36,450 млн"], [2_400_000, "2,4 млн"], [2_350_000, "2,350 млн"],
  [34_000_000, "34 млн"], [950_000, "950 тыс"], [950_500, "950,5 тыс"], [1_234, "1,234 тыс"], [500, "500 сум"],
  [-2_350_000, "−2,350 млн"], [0, "0 сум"], [36_456_789, "36,457 млн"], [123_450_000, "123,450 млн"],
];
for (const [value, text] of cases) assert.equal(compactMoney(value), text, `compactMoney(${value})`);
assert.equal(inUnit(950_000, "млн"), "0,950");
assert.equal(inUnit(900_000, "млн"), "0,9");
assert.equal(roundedMoney(36_450_000).number, "36,5");
assert.equal(roundedMoney(24_870_000).number, "24,9");
assert.equal(roundedMoney(34_000_000).number, "34");
assert.equal(fullNumber(15_750_000).replace(/\s/g, " "), "15 750 000");
for (let i = 0; i < 2000; i++) {
  const value = Math.round(Math.random() * 2_000_000_000);
  assert.doesNotMatch(compactMoney(value), /,\d\d(?!\d)/, `две цифры: ${value} → ${compactMoney(value)}`);
}

/* ---------- 2. Экраны ---------- */
const demo = process.env.DEMO_CABINET_EMAIL && process.env.DEMO_CABINET_PASSWORD
  ? query(`select count(*) from glow.accounts where email = '${process.env.DEMO_CABINET_EMAIL.replace(/'/g, "")}';`) === "1" : false;
if (demo) {
  const browser = await browserForTest();
  try {
    for (const width of [375, 1440]) {
      const context = await browser.newContext({ baseURL: base.href, viewport: { width, height: 900 }, isMobile: width < 768, hasTouch: width < 768, locale: "ru-RU", timezoneId: "Asia/Tashkent" });
      const page = await context.newPage();
      page.setDefaultTimeout(45000);
      await page.goto("/login");
      await page.getByLabel("Почта").fill(process.env.DEMO_CABINET_EMAIL);
      await page.getByLabel("Пароль", { exact: true }).fill(process.env.DEMO_CABINET_PASSWORD);
      await page.getByRole("button", { name: "Войти", exact: true }).click();
      await page.waitForURL("**/cabinet");
      for (const path of ["/cabinet/finances?p=this-month&cmp=month", "/cabinet/analytics", "/cabinet/clients", "/cabinet/stock", "/cabinet/stock?view=batches"]) {
        await page.goto(path);
        await page.waitForLoadState("networkidle");
        const text = await page.locator("main, .page").first().innerText();
        const bad = text.match(/\d+,\d\d\s*(млн|тыс)(?!\S)/g);
        assert.equal(bad, null, `${path} @${width}: две цифры после запятой: ${bad}`);
      }
      // «Финансы»: в плитке «Касса» видна полная сумма.
      await page.goto("/cabinet/finances?p=this-month&cmp=month");
      const cash = page.locator(".kpi", { has: page.getByTestId("cash") }).locator(".fit-full");
      await cash.waitFor();
      assert.match(await cash.innerText(), /^\d{1,3}(\s\d{3})+\s?сум$/, `полная сумма в «Кассе» @${width}`);
      await context.close();
    }
  } finally { await browser.close(); }
} else console.log("Демо-кабинета нет — экраны пропущены, проверено только правило.");
console.log("Формат сумм: проверки пройдены.");
