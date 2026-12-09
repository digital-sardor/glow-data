import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

await isolatedPanel(async fixture => {
  const base = new URL(await fixture.start());
  await fixture.app`select glow.panel_register('studio-ac@example.test','disabled-fixture',null)`;
  await fixture.app`select glow.panel_register('test-ac-helper@example.test','disabled-fixture',null)`;
  const escaped = '"name";@contact;Источник';
  await withAdminBrowser(async ({ context, report }) => {
    const ctx = await context(375);
    const page = await ctx.newPage();
    page.on("dialog", dialog => dialog.accept());
    const form = name => page.getByRole("form", { name, exact: true });
    const visit = async path => {
      const response = await page.goto(path);
      assert.ok(response?.ok(), path);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, path);
    };
    async function save(name) {
      await form(name).getByRole("button", { name, exact: true }).click();
      await form(name).getByText("Сохранено", { exact: true }).waitFor();
    }
    await visit("/admin");
    await page.getByRole("heading", { name: "Первые шаги" }).waitFor();
    await page.getByText("Задать цели", { exact: true }).click();
    await form("Сохранить цели").getByLabel("Новых кабинетов").fill("12");
    await form("Сохранить цели").getByLabel("Получить за месяц, сум").fill("600000");
    await save("Сохранить цели");
    assert.equal((await report("overview")).goals.cabinet_goal, 12);
    await page.getByRole("button", { name: "Найти: кабинет, лид или оплата", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Поиск и действия" });
    // Палитра ⌘K: первой строкой — поиск по панели, Enter открывает результаты.
    await dialog.getByRole("combobox").fill("studio-ac");
    await dialog.getByRole("option", { name: /Найти «studio-ac»/ }).waitFor();
    await dialog.getByRole("combobox").press("Enter");
    await page.waitForURL("**/admin/search?q=studio-ac");
    await page.getByText("studio-ac@example.test", { exact: true }).waitFor();

    await visit("/admin/sales");
    await page.getByText("Вставить список лидов", { exact: true }).click();
    await page.getByLabel("Список лидов", { exact: true }).fill(escaped);
    await save("Добавить список");
    const lead = (await report("sales")).leads.find(row => row.contact === "@contact");
    await visit("/admin/sales/leads/" + lead.id);
    await page.getByRole("heading", { name: "История лида" }).waitFor();
    await page.getByRole("button", { name: "Записать касание", exact: true }).click();
    await page.getByLabel("О чём договорились").fill("Договорились о показе");
    await save("Записать касание");
    assert.equal((await report("lead", lead.id)).touches.length, 1);
    const [cabinet] = await report("cabinets");

    await visit("/admin/billing/invoice/" + cabinet.cabinet_id);
    await page.getByRole("link", { name: "Реквизиты исполнителя", exact: true }).click();
    await page.getByLabel("Название сервиса").fill("Glow Учебный");
    await page.getByLabel("Контакт владельца для косметологов").fill("@glow_demo");
    await page.getByLabel("Реквизиты исполнителя для счёта").fill("Реквизиты учебного исполнителя");
    await save("Сохранить реквизиты и контакты");
    await page.getByRole("button", { name: "Настроить приложение" }).click();
    assert.match(await page.locator(".adm-otp-key").innerText(), /^[A-Z2-7]{32}$/);
    await page.getByRole("button", { name: "Отмена", exact: true }).click();

    await visit("/admin/billing?cabinet=" + cabinet.cabinet_id + "&renew=1");
    await page.getByLabel("Сумма, сум", { exact: true }).fill("190000");
    await page.getByLabel("Оплачено до", { exact: true }).fill("2035-01-01");
    await save("Оплачено и продлить");
    const detail = await report("cabinet", cabinet.cabinet_id);
    assert.equal(detail.payments.length, 1);
    assert.equal(detail.paid_until, "2035-01-01");
    await visit("/admin/billing/invoice/" + cabinet.cabinet_id);
    await page.getByText("Реквизиты учебного исполнителя", { exact: true }).waitFor();
    await page.emulateMedia({ media: "print" });
    assert.equal(await page.getByRole("button", { name: "Распечатать" }).count(), 0);
    assert.equal(await page.locator(".invoice").isVisible(), true);
    await page.emulateMedia({ media: "screen" });

    await visit("/admin/product?idea=new");
    await page.getByLabel("Название идеи").fill("Новая подсказка");
    await save("Сохранить идею");
    assert.ok((await report("product")).ideas.some(row => row.title === "Новая подсказка"));

    await visit("/admin/log");
    await page.getByText("Фильтры", { exact: true }).click();
    await page.getByLabel("Раздел", { exact: true }).selectOption("payments");
    await page.getByRole("button", { name: "Применить", exact: true }).click();
    await page.getByText("Было → стало", { exact: true }).click();
    await page.getByRole("table", { name: "Изменённые поля" }).waitFor();
    const downloaded = page.waitForEvent("download");
    await page.getByRole("link", { name: "Выгрузить журнал", exact: true }).click();
    const csv = await readFile(await (await downloaded).path(), "utf8");
    assert.match(csv, /Сардор/);
    assert.match(csv, /payments\.insert/);
    assert.ok(!csv.includes("test-ac-helper@example.test"));
    await ctx.close();

    const laptop = await context(1440);
    const desk = await laptop.newPage();
    await desk.goto("/admin");
    await desk.getByRole("navigation", { name: "Панель сервиса", exact: true })
      .getByRole("button", { name: /^Найти(?:\s|$)/ }).waitFor();
    await desk.keyboard.press("Control+k");
    await desk.getByRole("dialog", { name: "Поиск и действия" }).waitFor();
    await desk.keyboard.press("Escape");
    await desk.getByRole("dialog", { name: "Поиск и действия" }).waitFor({ state: "hidden" });
    await laptop.close();
  }, { ...fixture, base });
});
console.log("Очередь AC в Chrome: пульт, поиск и клавиши, лид, касание, оплата, счёт, идея, настройки и CSV.");
