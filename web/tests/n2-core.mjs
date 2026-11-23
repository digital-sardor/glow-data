import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { checkIsolation } from "./helpers/n2-isolation.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";

await checkIsolation();
await withTestCabinet("core", async user => {
  const browser = await browserForTest();
  try {
    const context = await browser.newContext({ baseURL: base.href, viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    const failures = [];
    page.on("pageerror", error => failures.push(error.message));
    await authenticate(page, user, false);
    await page.getByRole("button", { name: "Профиль и настройки" }).filter({ visible: true }).first().click();
    const sheet = page.getByRole("dialog", { name: "Профиль" });
    await sheet.locator('button[value="pro"][aria-pressed="true"]').waitFor();
    await sheet.getByRole("button", { name: "Базовая", exact: true }).click();
    await sheet.locator('button[value="basic"][aria-pressed="true"]').waitFor();
    await sheet.getByRole("link", { name: "Настройки", exact: true }).click();
    await page.waitForURL("**/cabinet/settings");
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      for (const theme of ["light", "dark"]) {
        await page.evaluate(value => localStorage.setItem("glow-theme", value), theme);
        await page.reload();
        await page.locator(`html[data-theme="${theme}"] button[value="basic"][aria-pressed="true"]`).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.equal(await page.locator(".nav-list li").count(), 5);
        const shots = process.env.TEST_SCREENSHOT_DIR;
        if (shots) {
          await mkdir(shots, { recursive: true });
          await page.screenshot({ path: join(shots, `settings-${width}-${theme}.png`) });
        }
      }
    }
    await page.goto("/cabinet/analytics");
    await page.getByText("Приёмов в кабинете", { exact: false }).waitFor();
    assert.match(await page.locator(".card").innerText(), /Приёмов в кабинете\s*·\s*0/);
    await page.getByRole("link", { name: "Выбрать версию" }).click();
    await page.getByRole("button", { name: "Pro", exact: true }).click();
    await page.locator('button[value="pro"][aria-pressed="true"]').waitFor();
    await page.goto("/cabinet/analytics");
    await page.getByText("Аналитика появится после первых приёмов", { exact: true }).waitFor();
    await user.inCabinet(async sql => {
      const [pref] = await sql`select value from glow.cabinet_prefs where key = 'cabinet-tier'`;
      assert.equal(pref.value, "pro");
      const [client] = await sql`insert into glow.clients (name) values ('Тестовая клиентка') returning id`;
      await sql`insert into glow.visits (client_id, visited_on) values (${client.id}, glow.business_date())`;
    });
    await page.goto("/cabinet/settings");
    await page.getByRole("button", { name: "Базовая", exact: true }).click();
    await page.locator('button[value="basic"][aria-pressed="true"]').waitFor();
    await page.goto("/cabinet/analytics");
    assert.match(await page.locator(".card").filter({ hasText: "Приёмов в кабинете" }).innerText(), /Приёмов в кабинете\s*·\s*1/);
    assert.deepEqual(failures, []);
    console.log("Ядро: версия сохраняется, профиль и настройки согласованы, данные Pro закрываются; 375 и 1440, обе темы.");
  } finally {
    await browser.close();
  }
});
