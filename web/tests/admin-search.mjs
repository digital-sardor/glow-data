import assert from "node:assert/strict";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

await withAdminBrowser(async ({context}) => {
  for (const width of [320,1093]) {
    const ctx = await context(width);
    try {
      const page = await ctx.newPage();
      page.setDefaultTimeout(8000);
      await page.goto("/admin/cabinets", {waitUntil:"networkidle"});
      await page.keyboard.press("Control+k");
      const dialog = page.getByRole("dialog", {name:"Поиск и действия"});
      const field = dialog.getByRole("combobox");
      await field.fill("Поиск по тестовому кабинету");
      await dialog.getByRole("button",{name:"Очистить поиск"}).click();
      assert.equal(await field.inputValue(),"");
      assert.ok(await field.evaluate(el=>el===document.activeElement));
      await field.press("Escape");
      await dialog.waitFor({state:"hidden"});
      const search = page.getByRole("searchbox");
      await search.fill("Набор для проверки");
      await page.getByRole("button",{name:"Сохранить набор"}).click();
      const form = page.getByRole("form",{name:"Записать набор"});
      const name = form.getByLabel("Название набора");
      const submit = form.getByRole("button",{name:"Записать набор"});
      await submit.click();
      assert.match(await name.evaluate(field => field.validationMessage), /Заполните/);
      await name.fill("Учебный набор");
      await ctx.setOffline(true);
      await page.waitForFunction(() => !navigator.onLine);
      await submit.click();
      await form.getByRole("alert").filter({hasText:"Нет связи"}).waitFor();
      assert.equal(await name.inputValue(), "Учебный набор");
      await ctx.setOffline(false);
      await page.waitForFunction(() => navigator.onLine);
      await name.fill("Учебный набор 2");
      assert.equal(await form.getByRole("alert").count(), 0);
      await page.keyboard.press("Escape");
      await form.waitFor({state:"hidden"});
      await page.getByRole("button",{name:"Очистить поиск"}).click();
      assert.equal(await search.inputValue(),"");
      assert.ok(await search.evaluate(field => document.activeElement === field));
      console.log("PASS",width,"обязательное поле, обрыв связи, сохранность ввода, очистка и фокус");
    } finally {
      await ctx.close();
    }
  }
});
