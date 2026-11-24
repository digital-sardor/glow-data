import assert from "node:assert/strict";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";
await withAdminBrowser(async ({ context, report }) => {
  const ctx = await context(1440),
    page = await ctx.newPage();
  await page.goto("/admin/sales");
  const sales = await report("sales");
  assert.equal(await page.getByRole("list", { name: "Лиды по статусам" }).getByRole("listitem").count(), 5);
  await page.getByRole("link", { name: "Таблица", exact: true }).click();
  const table = page.getByRole("table");
  await table.waitFor();
  assert.equal(await table.locator("tbody tr").count(), sales.leads.length);
  await page.getByRole("link", { name: "Приглашения", exact: true }).click();
  await page.getByRole("heading", { name: /^Приглашения/ }).waitFor();
  await page.goto("/admin/billing");
  const data = await report("payments");
  await page.getByRole("heading", { name: "Оплаты и тарифы" }).waitFor();
  const ledger = page.getByRole("region", { name: "Последние оплаты" });
  const rows = ledger.getByRole("listitem");
  assert.equal(await rows.count(), Math.min(10, data.payments.length));
  if (data.payments.length > 10) {
    const firstPage = await rows.allTextContents();
    await ledger.getByRole("link", { name: "Раньше", exact: true }).click();
    await ledger.getByText(/^Страница 2 из /).waitFor();
    assert.equal(await rows.count(), Math.min(10, data.payments.length - 10));
    await ledger.getByRole("link", { name: "Новее", exact: true }).click();
    await ledger.getByText(/^Страница 1 из /).waitFor();
    assert.deepEqual(await rows.allTextContents(), firstPage);
  }
  await page.getByRole("link", { name: "Внести оплату", exact: true }).click();
  const amount = page.getByRole("form", { name: "Записать оплату" }).getByLabel("Сумма, сум", { exact: true });
  await amount.fill("19,50");
  assert.equal(await amount.evaluate((e) => e.validity.valid), false);
  await page.goto("/admin/inbox");
  await page.getByRole("link", { name: "Что нового", exact: true }).click();
  await page.getByRole("link", { name: "Написать новость" }).click();
  assert.equal(await page.getByLabel("Публикация", { exact: true }).inputValue(), "false");
  await page.getByRole("link", { name: "Объявление", exact: true }).click();
  assert.equal(await page.getByLabel("Текст объявления").inputValue(), (await report("messages")).announcement);
  await ctx.close();
});
console.log("Продажи, приглашения, оплаты, новости и объявление проверены в браузере.");
