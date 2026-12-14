import assert from "node:assert/strict";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";
await isolatedPanel(async (fixture) => {
  const base = new URL(await fixture.start());
  const email = "directory@example.test";
  await fixture.app`select glow.panel_register(${email}, 'disabled-fixture', null)`;
  await withAdminBrowser(
    async ({ context, report }) => {
      const ctx = await context(375),
        page = await ctx.newPage();
      const [user] = await report("cabinets");
      const data = await report("overview");
      await page.goto("/admin");
      await page.getByRole("heading", { name: "Обзор", exact: true }).waitFor();
      assert.ok((await page.getByLabel("Сервис сейчас").innerText()).includes(String(data.metrics.cabinets)));
      await page.goto("/admin/cabinets");
      await page.getByRole("searchbox").fill(user.email);
      await page.getByRole("button", { name: "Таблица", exact: true }).click();
      const column = page.getByRole("columnheader", { name: "Кабинет", exact: true });
      await column.getByRole("button").click();
      assert.equal(await column.getAttribute("aria-sort"), "descending");
      assert.equal(await page.getByRole("searchbox").inputValue(), user.email);
      await page.getByRole("button", { name: "Список", exact: true }).click();
      const link = page.locator(".dt-card:visible");
      assert.equal(await link.count(), 1);
      await link.click();
      await page.waitForURL("**/admin/cabinets/" + user.cabinet_id);
      await page.getByRole("heading", { name: "Активация", exact: true }).waitFor();
      await page.getByText("Изменить заметку и контакт", { exact: true }).click();
      const note = page.getByRole("form", { name: "Сохранить заметку" });
      await note.getByLabel("Заметка", { exact: true }).fill("Показ в четверг");
      await note.getByLabel("Контакт косметолога").fill("+998 00 000 00 01");
      await note.getByRole("button", { name: "Сохранить заметку", exact: true }).click();
      await note.getByText("Сохранено", { exact: true }).waitFor();
      const stored = await report("cabinet", user.cabinet_id);
      assert.equal(stored.note, "Показ в четверг");
      assert.match(
        await page.getByRole("link", { name: "WhatsApp" }).getAttribute("href"),
        /^https:\/\/wa\.me\/998000000001\?text=/,
      );
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= 375), true);
      await ctx.close();
    },
    { ...fixture, base },
  );
});
console.log("Обзор, поиск кабинета, карточка и запись заметки проверены на телефоне.");
