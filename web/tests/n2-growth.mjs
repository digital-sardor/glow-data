// Новый набор работает только с временными кабинетами. Для приёмки открытых экранов:
// N2_GROWTH_PREVIEW=1 TEST_BASE_URL=http://127.0.0.1:<порт> npm run test:n2:growth
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { reviewContacts, writeImport } from "../features/growth/import-data.ts";
import { findInCabinet } from "../features/growth/search-data.ts";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest, query } from "./local.mjs";
import { audit } from "./n2-layout.mjs";

const contacts = "Дилноза Проверочная, +998 90 111-23-45\nДубль 90 111-23-45\nстрока без телефона";
assert.deepEqual(reviewContacts(contacts, []).map(row => row.status), ["ready", "duplicate", "invalid"]);
assert.equal(reviewContacts("Гульнора – не номер", [])[0].status, "invalid");
assert.equal(reviewContacts("Дилноза+998(90)111-23-45", ["00998901112345"])[0].status, "duplicate");
assert.throws(() => reviewContacts("Дилноза 12345\n".repeat(101), []), /100/);

const migration = readFileSync(new URL("../../infra/n2-growth.sql", import.meta.url), "utf8");
// При прямом запуске набора повторяем только свою добавляющую миграцию.
query(`select pg_advisory_lock(742167081);\n${migration}`);
query(`select pg_advisory_lock(742167081);\n${migration}`);
const requireOpen = process.env.N2_GROWTH_PREVIEW === "1";

async function verifyShare(page, owner) {
  const paths = ["/cabinet/growth/windows", "/cabinet/growth/price"];
  await owner.inCabinet(async sql => {
    const [client] = await sql`select id from glow.clients where name = 'Дилноза Проверочная'`;
    const [service] = await sql`insert into glow.services (name, price_sum, minutes)
      values ('Проверочная процедура', 1000000, 60) returning id`;
    await sql`insert into glow.services (name, price_sum, minutes)
      select 'Услуга ' || i || ' для проверки длинного прайса', 1000000, 60 from generate_series(1, 7) i`;
    await sql`insert into glow.services (name) values ('Услуга без цены')`;
    await sql`insert into glow.schedule_week (weekday, starts_at, ends_at)
      values (extract(isodow from glow.business_date() + 1)::int - 1, '09:00', '12:00')`;
    await sql`insert into glow.appointments (client_id, service_id, scheduled_on, scheduled_at, duration_minutes)
      values (${client.id}, ${service.id}, glow.business_date() + 1, '10:00', 60)`;
  });
  for (const path of paths) {
    const response = await page.goto(path);
    if (requireOpen) assert.equal(response?.status(), 200);
    if (response?.status() === 404) continue;
    assert.equal(response?.status(), 200);
    for (const width of [375, 440, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ["light", "dark"]) {
        await page.evaluate(value => localStorage.setItem("glow-theme", value), theme);
        await page.goto(path);
        const downloadLink = page.getByRole("link", { name: /Скачать PNG/ }).first();
        await downloadLink.waitFor();
        const words = await page.evaluate(() => window.growthCanvasText);
        assert.ok(words.length);
        assert.ok(!words.some(word => /Дилноза|901112345|Услуга без цены/.test(word)));
        if (path.endsWith("windows")) {
          assert.ok(words.some(word => word.includes("09:00–10:00") && word.includes("11:00–12:00")), words.join(" / "));
        } else {
          assert.ok(words.includes("Проверочная процедура"));
          assert.ok(words.some(word => word.replace(/\s/g, "") === "1000000сум"));
          assert.ok((await page.getByRole("link", { name: /Скачать PNG/ }).count()) > 1);
        }
        const [download] = await Promise.all([page.waitForEvent("download"), downloadLink.click()]);
        assert.match(download.suggestedFilename(), /^glow-(price|free-windows)(-\d+)?\.png$/);
        const bytes = readFileSync(await download.path());
        assert.equal(bytes.subarray(1, 4).toString(), "PNG");
        assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1080, 1920]);
        await page.mouse.move(1, 1);
        await page.waitForTimeout(220);
        assert.deepEqual(await page.evaluate(audit, { touch: width < 768, scope: ".growth-page" }), [], `${path} ${width} ${theme}`);
      }
    }
  }
}

await withTestCabinet("growth-a", async owner => {
  await withTestCabinet("growth-b", async other => {
    const [first, second] = await Promise.all([owner.inCabinet(sql => writeImport(sql, contacts)), owner.inCabinet(sql => writeImport(sql, contacts))]);
    assert.deepEqual([first, second].sort(), [0, 1], "Параллельные импорты добавляют клиента один раз");
    const hits = await owner.inCabinet(sql => findInCabinet(sql, "901112345"));
    assert.equal(hits[0]?.name, "Дилноза Проверочная");
    assert.equal((await other.inCabinet(sql => findInCabinet(sql, "Дилноза"))).length, 0);
    assert.equal((await owner.inCabinet(sql => findInCabinet(sql, "%_"))).length, 0);
    assert.equal(await other.inCabinet(sql => writeImport(sql, contacts)), 1, "Телефон во втором кабинете независим");
  });

  const browser = await browserForTest();
  try {
    const context = await browser.newContext({ baseURL: base.href, viewport: { width: 1440, height: 900 }, locale: "ru-RU", reducedMotion: "reduce" });
    await context.addInitScript(() => {
      window.growthCanvasText = [];
      const fillText = CanvasRenderingContext2D.prototype.fillText;
      CanvasRenderingContext2D.prototype.fillText = function(text, ...args) {
        if (this.canvas.width === 1080 && this.canvas.height === 1920) window.growthCanvasText.push(text);
        return fillText.call(this, text, ...args);
      };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(8_000);
    const anonymous = await page.goto("/cabinet/growth/import");
    assert.ok(anonymous && new URL(page.url()).pathname === "/login");
    await authenticate(page, owner, false);

    const path = "/cabinet/growth/import";
    const response = await page.goto(path);
    if (requireOpen) assert.equal(response?.status(), 200);
    if (response?.status() === 404) {
      assert.equal(response?.status(), 404, "Выключенный рост не открывается по прямому адресу");
      assert.equal(await page.getByRole("button", { name: "Поиск по кабинету" }).count(), 0);
    } else {
      assert.equal(response?.status(), 200);
      await page.getByLabel("Список клиентов").fill(`Другая запись 90 111-23-45\nОйдин Проверочная +998 90 111-67-89\nбез телефона`);
      await page.getByRole("button", { name: "Предпросмотр" }).click();
      await page.getByText("Дубль", { exact: true }).waitFor();
      await page.getByText("Строка 3", { exact: true }).waitFor();
      await page.getByRole("button", { name: "Добавить клиентов: 1" }).click();
      await page.getByText("Добавлено клиентов: 1").waitFor();
      assert.equal((await owner.inCabinet(sql => findInCabinet(sql, "Ойдин"))).length, 1);

      await page.keyboard.press("Control+k");
      const dialog = page.getByRole("dialog", { name: "Поиск по кабинету" });
      await dialog.waitFor();
      for (const name of ["Записать", "Новый клиент", "Приход", "Расход"]) {
        assert.equal(await dialog.getByRole("link", { name, exact: true }).count(), 1, name);
      }
      await dialog.getByRole("searchbox").fill("Ойдин");
      await dialog.getByRole("link", { name: /Ойдин Проверочная/ }).click();
      await page.waitForURL(/\/cabinet\/clients\/[\w-]+/);
      await page.getByRole("heading", { name: "Ойдин Проверочная" }).waitFor();
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto("/cabinet");
      await page.getByRole("button", { name: "Поиск по кабинету" }).filter({ visible: true }).first().click();
      const mobileDialog = page.getByRole("dialog", { name: "Поиск по кабинету" });
      await mobileDialog.getByRole("link", { name: "Приход" }).click();
      await page.getByRole("heading", { name: "Поступление препарата" }).waitFor();
      for (const { action, title } of [
        { action: "Записать", title: "Записать клиента" },
        { action: "Новый клиент", title: "Новый клиент" },
      ]) {
        await page.goto("/cabinet");
        await page.locator("#content").getByRole("button", { name: "Поиск по кабинету" }).click();
        await mobileDialog.getByRole("link", { name: action, exact: true }).click();
        await page.getByRole("dialog", { name: title }).waitFor();
      }

      await page.goto("/cabinet");
      await page.locator("#content").getByRole("button", { name: "Поиск по кабинету" }).click();
      await mobileDialog.getByRole("link", { name: "Расход", exact: true }).click();
      await page.locator("#add-expense").waitFor();

      for (const width of [375, 440, 768, 1440]) {
        await page.setViewportSize({ width, height: 900 });
        for (const theme of ["light", "dark"]) {
          await page.evaluate(value => localStorage.setItem("glow-theme", value), theme);
          await page.goto(path);
          await page.getByLabel("Список клиентов").fill(contacts);
          await page.getByRole("button", { name: "Предпросмотр" }).click();
          await page.getByText("Дубль", { exact: true }).first().waitFor();
          await page.mouse.move(1, 1);
          await page.waitForTimeout(220);
          await page.evaluate(() => document.fonts.ready);
          assert.deepEqual(await page.evaluate(audit, { touch: width < 768, scope: ".growth-page" }), [], `Импорт ${width} ${theme}`);
        }
      }
    }
    await verifyShare(page, owner);
  } finally {
    await browser.close();
  }
});
console.log("n2-growth: части А и Б, изоляция, параллельный импорт и доступ в браузере проверены");
