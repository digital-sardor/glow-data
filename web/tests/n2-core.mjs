import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { checkIsolation } from "./helpers/n2-isolation.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";

async function compareChoices(page, count) {
  await page.goto("/cabinet/finances?p=this-month&cmp=year");
  await page.getByRole("button", { name: /Изменить период и сравнение/ }).click();
  const group = page.getByRole("radiogroup", { name: "С чем сравнить" });
  await group.waitFor();
  assert.equal(await group.getByRole("radio").count(), count);
  assert.match(await group.locator('[aria-checked="true"]').innerText(), count === 1 ? /предыдущ/i : /год назад/i);
  await page.keyboard.press("Escape");
}

await checkIsolation();
await withTestCabinet("core", async user => {
  const browser = await browserForTest();
  try {
    const context = await browser.newContext({ baseURL: base.href, viewport: { width: 375, height: 812 } });
    const page = await context.newPage();
    const failures = [];
    page.on("pageerror", error => failures.push(error.message));
    await authenticate(page, user, false);
    // Этот кабинет создан без подписки. API должен брать версию из настроек
    // и перечитывать её после переключения в том же браузере.
    const historyStatus = async () => (await context.request.get("/api/stock/movements")).status();
    assert.equal(await historyStatus(), 200);
    await page.goto("/cabinet#quick-appointment");
    // Без графика — ближайшие 15 минут (F, 24.11: пустое время ломало быструю запись в кабинете без графика).
    assert.match(await page.getByRole("dialog").getByLabel("Время записи").inputValue(), /^([01]\d|2[0-3]):(00|15|30|45)$/);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Профиль и настройки" }).filter({ visible: true }).first().click();
    const sheet = page.getByRole("dialog", { name: "Профиль" });
    await sheet.locator('button[value="pro"][aria-checked="true"]').waitFor();
    const notifications = sheet.getByRole("link", { name: "Уведомления" });
    await notifications.waitFor();
    await sheet.getByRole("radio", { name: /^Базовая/ }).click();
    await sheet.locator('form[aria-busy="false"] button[value="basic"][aria-checked="true"]').waitFor();
    await notifications.waitFor({ state: "detached" });
    assert.equal(await historyStatus(), 404);
    await sheet.getByRole("link", { name: "Настройки", exact: true }).click();
    await page.waitForURL("**/cabinet/settings");
    await page.getByRole("navigation", { name: "Группы настроек" }).waitFor();
    assert.equal(await page.getByRole("link", { name: /^Расходы/ }).count(), 0);
    for (const width of [375, 1440]) {
      await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
      for (const theme of ["light", "dark"]) {
        await page.evaluate(value => localStorage.setItem("glow-theme", value), theme);
        await page.reload({ waitUntil: "domcontentloaded" });
        await page.locator(`html[data-theme="${theme}"] button[value="basic"][aria-checked="true"]`).waitFor();
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        assert.equal(await page.locator(".nav-list li").count(), 5);
        for (const name of ["Сегодня", "Клиенты"]) {
          const count = page.getByRole("navigation", { name: "Кабинет" }).getByRole("link", { name, exact: true }).locator(".count");
          assert.equal(await count.isVisible(), width >= 1200);
          assert.equal(await count.textContent(), "0");
        }
        const shots = process.env.TEST_SCREENSHOT_DIR;
        if (shots) {
          await mkdir(shots, { recursive: true });
          await page.screenshot({ path: join(shots, `settings-${width}-${theme}.png`) });
        }
      }
    }
    await compareChoices(page, 1);
    await page.goto("/cabinet/analytics");
    await page.getByText("Приёмов в кабинете", { exact: false }).waitFor();
    const lock = page.getByRole("region", { name: "Аналитика — в Pro" });
    assert.equal(await page.locator(".pro-lock-figure").count(), 0);
    await page.getByText(/появятся после первых приёмов/).waitFor();
    await page.getByRole("link", { name: "Открыть в Pro" }).click();
    await page.getByRole("radio", { name: /^Pro/ }).click();
    await page.locator('form[aria-busy="false"] button[value="pro"][aria-checked="true"]').waitFor();
    assert.equal(await historyStatus(), 200);
    await page.goto("/cabinet/analytics");
    await page.getByText("Аналитика появится после первых приёмов", { exact: true }).waitFor();
    await compareChoices(page, 4);
    await user.inCabinet(async sql => {
      const [pref] = await sql`select value from glow.cabinet_prefs where key = 'cabinet-tier'`;
      assert.equal(pref.value, "pro");
      const [client] = await sql`insert into glow.clients (name) values ('Тестовая клиентка') returning id`;
      await sql`insert into glow.visits (client_id, visited_on) values
        (${client.id}, glow.business_date()), (${client.id}, glow.business_date() - 7), (${client.id}, glow.business_date() - 400)`;
      await sql`insert into glow.charges (client_id, amount_sum, recorded_on) values
        (${client.id}, 1000000, glow.business_date()), (${client.id}, 500000, glow.business_date() - 400)`;
    });
    await page.goto("/cabinet/settings#version");
    await page.getByRole("radio", { name: /^Базовая/ }).click();
    await page.locator('form[aria-busy="false"] button[value="basic"][aria-checked="true"]').waitFor();
    await page.goto("/cabinet/analytics");
    assert.equal(await lock.locator(".pro-lock-figure").innerText(), "3");
    const year = page.getByRole("region", { name: "За последние 12 месяцев" });
    assert.match(await year.locator("dd").first().innerText(), /1\s000\s000\sсум/);
    assert.equal(await year.locator("dd").nth(1).innerText(), "1");
    assert.equal(await page.locator(".nav-list").getByRole("link", { name: "Клиенты", exact: true }).locator(".count").textContent(), "1");
    assert.deepEqual(failures, []);
    console.log("Ядро: версия сохраняется, профиль и настройки согласованы, данные Pro закрываются; 375 и 1440, обе темы.");
  } finally {
    await browser.close();
  }
});
