// Новый набор работает только с временными кабинетами. Для приёмки открытых экранов:
// N2_GROWTH_PREVIEW=1 TEST_BASE_URL=http://127.0.0.1:<порт> npm run test:n2:growth
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { changeArchive, undoArchive } from "../features/growth/archive-data.ts";
import { writeFeedback } from "../features/growth/feedback-data.ts";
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

const shots = process.env.N2_GROWTH_SHOTS;
if (shots) mkdirSync(shots, { recursive: true });

async function layout(page, name, width, theme, scope = ".growth-page") {
  await page.mouse.move(1, 1);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(220);
  assert.deepEqual(await page.evaluate(audit, { touch: width < 1024, scope }), [], `${name} ${width} ${theme}`);
  if (shots) await page.screenshot({ path: join(shots, `${name.split("/").at(-1)}-${width}-${theme}.png`), fullPage: true });
}

async function verifyToolsData(owner, other) {
  const feedbackKey = randomUUID();
  const clientId = await owner.inCabinet(async sql => {
    const [{ id }] = await sql`insert into glow.clients (name) values ('Клиент для архива') returning id`;
    await writeFeedback(sql, feedbackKey, "Проверка изоляции сообщения.");
    await writeFeedback(sql, feedbackKey, "Повтор не заменяет запись.");
    const [message] = await sql`select body from glow.developer_feedback where id = ${feedbackKey}`;
    assert.equal(message.body, "Проверка изоляции сообщения.");
    return id;
  });

  const { token } = await owner.inCabinet(sql => changeArchive(sql, clientId, "archive"));
  await other.inCabinet(async sql => {
    assert.equal(await changeArchive(sql, clientId, "restore"), null);
    assert.equal(await undoArchive(sql, clientId, token), null);
    assert.equal((await sql`select id from glow.developer_feedback where id = ${feedbackKey}`).length, 0);
  });

  await owner.inCabinet(async sql => {
    assert.deepEqual(await undoArchive(sql, clientId, token), { archived: false });
    assert.equal(await undoArchive(sql, clientId, token), null, "Один токен действует только один раз");
    const archived = await changeArchive(sql, clientId, "archive");
    assert.equal(await changeArchive(sql, clientId, "archive"), null, "Повтор архива не заменяет токен");
    const restored = await changeArchive(sql, clientId, "restore");
    assert.equal(await undoArchive(sql, clientId, archived.token), null, "Старый токен недействителен");
    await sql`update glow.clients set archive_changed_at = clock_timestamp() - interval '6 seconds' where id = ${clientId}`;
    assert.equal(await undoArchive(sql, clientId, restored.token), null, "Истёкшее окно отмены закрыто на сервере");
  });
}

async function verifyTools(page, owner) {
  const archive = "/cabinet/growth/archive";
  const feedback = "/cabinet/growth/feedback";
  const news = "/cabinet/growth/new";
  const response = await page.goto(archive);
  if (requireOpen) assert.equal(response?.status(), 200);
  if (response?.status() === 404) {
    for (const path of [feedback, news]) assert.equal((await page.goto(path))?.status(), 404);
    return;
  }
  assert.equal(response?.status(), 200);

  const [{ id }] = await owner.inCabinet(sql => sql`select id from glow.clients where name = 'Дилноза Проверочная'`);
  const record = `/cabinet/clients/${id}`;
  await page.goto(record);
  await page.locator(".growth-archive-menu:not([open]) > summary").click();
  const reminder = page.locator(".growth-archive-menu").getByText(/У клиентки есть запись на .+ в 10:00\./);
  for (const width of [375,1440]) for (const theme of ["light","dark"]) {
    await page.setViewportSize({width,height:width===375?812:900});
    await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
    await reminder.waitFor();
    await layout(page, "archive-confirmation", width, theme, ".growth-archive-control");
  }
  await page.getByRole("button", { name: "В архив", exact: true }).click();
  await page.getByRole("status").filter({hasText:/Клиент в архиве\. У клиентки есть запись на .+ в 10:00\./}).waitFor();
  await page.getByRole("button", { name: "Отменить архивирование" }).click();
  await page.getByText("Действие отменено.").waitFor();
  await page.locator(".growth-archive-menu:not([open]) > summary").click();
  await page.getByRole("button", { name: "В архив", exact: true }).click();
  await page.getByRole("button", { name: "Отменить архивирование" }).waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Вернуть из архива" }).waitFor();
  assert.equal((await owner.inCabinet(sql => findInCabinet(sql, "901112345"))).length, 0);
  assert.equal((await owner.inCabinet(sql => sql`select id from glow.appointments where client_id = ${id}`)).length, 1,
    "Архивирование не меняет существующую запись");

  await page.goto("/cabinet/clients");
  assert.equal(await page.getByText("Дилноза Проверочная", { exact: true }).count(), 0);
  await page.getByRole("link", { name: "Архив", exact: true }).click();
  await page.getByRole("link", { name: /Дилноза Проверочная/ }).waitFor();

  for (const width of [375, 440, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const theme of ["light", "dark"]) {
      await page.evaluate(value => localStorage.setItem("glow-theme", value), theme);
      for (const path of ["/cabinet/growth", archive, feedback, news]) {
        await page.goto(path);
        if (path === feedback) {
          await page.getByRole("textbox", { name: "Сообщение" }).fill("Проверка формы во временном кабинете.");
        }
        await layout(page, path, width, theme);
      }
    }
  }

  await page.goto(archive);
  await page.getByRole("link", { name: /Дилноза Проверочная/ }).click();
  await page.getByRole("button", { name: "Вернуть из архива" }).click();
  await page.getByRole("button", { name: "Отменить восстановление" }).click();
  await page.getByText("Действие отменено.").waitFor();
  await page.getByRole("button", { name: "Вернуть из архива" }).click();
  await page.getByText("Клиент возвращён в список.").waitFor();
  await page.goto("/cabinet/clients");
  await page.getByText("Дилноза Проверочная", { exact: true }).first().waitFor();

  await page.goto(feedback);
  await page.getByRole("textbox", { name: "Сообщение" }).fill("Проверка формы во временном кабинете.");
  await page.getByRole("button", { name: "Сохранить сообщение" }).click();
  await page.getByText("Сообщение сохранено в кабинете.").waitFor();
  assert.equal((await owner.inCabinet(sql => sql`select id from glow.developer_feedback where body = 'Проверка формы во временном кабинете.'`)).length, 1);
}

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
  let accessible = false;
  const unexpected=[];
  page.on("request",req=>{
    const url=new URL(req.url());
    if(url.searchParams.has("_rsc") && /^\/[0-9a-f-]{36}$/i.test(url.pathname))unexpected.push("blob-prefetch");
  });
  for (const path of paths) {
    const response = await page.goto(path);
    if (requireOpen) assert.equal(response?.status(), 200);
    if (response?.status() === 404) continue;
    assert.equal(response?.status(), 200);
    accessible = true;
    for (const width of [375, 440, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      for (const theme of ["light", "dark"]) {
        await page.evaluate(value => localStorage.setItem("glow-theme", value), theme);
        await page.goto(path);
        const downloadLink = page.getByRole("link", { name: /Скачать PNG/ }).first();
        await downloadLink.waitFor();
        assert.ok((await downloadLink.getAttribute("href")).startsWith("blob:"));
        assert.ok(await downloadLink.getAttribute("download"));
        assert.deepEqual(unexpected,[],"PNG download triggered a page prefetch");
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
        await layout(page, path, width, theme);
      }
    }
  }
  if (accessible) {
    await page.goto("/cabinet/settings/services");
    await page.getByRole("link", { name: "Скачать прайс" }).click();
    await page.waitForURL("**/cabinet/growth/price");
    // Второй вход к картинке окон — в «Настройки → График» рядом с рабочими часами (Ядро убрало строку из «Сегодня», 24.11).
    await page.goto("/cabinet/settings#settings-schedule");
    await page.getByRole("link", { name: "Картинка свободных окон" }).click();
    await page.waitForURL("**/cabinet/growth/windows");
    try {
      await owner.inCabinet(sql => sql`insert into glow.cabinet_prefs (key, value) values ('cabinet-tier', 'basic')
        on conflict (cabinet_id, key) do update set value = excluded.value`);
      for (const path of paths) assert.equal((await page.goto(path))?.status(), 404);
    } finally {
      await owner.inCabinet(sql => sql`update glow.cabinet_prefs set value = 'pro' where key = 'cabinet-tier'`);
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
    await verifyToolsData(owner, other);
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
    page.setDefaultNavigationTimeout(45_000);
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
      await dialog.getByRole("searchbox").fill("Расход");
      await dialog.getByRole("link", { name: "Расход", exact: true }).waitFor();
      await dialog.getByRole("searchbox").fill("Препараты");
      await dialog.getByRole("link", { name: "Препараты", exact: true }).waitFor();
      await dialog.getByRole("searchbox").fill("Ойдин");
      await dialog.getByRole("link", { name: /Ойдин Проверочная/ }).click();
      await page.waitForURL(/\/cabinet\/clients\/[\w-]+/);
      await page.getByRole("heading", { name: "Ойдин Проверочная" }).waitFor();
      await page.setViewportSize({ width: 375, height: 812 });
      await page.goto("/cabinet");
      assert.equal(await page.getByRole("navigation", { name: "Кабинет" }).locator("ul a").count(), 5);
      assert.equal(await page.getByRole("navigation", { name: "Кабинет" }).getByRole("button", { name: "Поиск по кабинету" }).count(), 0);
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
          await layout(page, path, width, theme);
          await page.keyboard.press("Control+k");
          const dialog = page.getByRole("dialog", { name: "Поиск по кабинету" });
          await dialog.waitFor();
          await layout(page, "search", width, theme, ".growth-search");
          await page.keyboard.press("Escape");
          await dialog.waitFor({ state: "hidden" });
        }
      }
    }
    await verifyShare(page, owner);
    await verifyTools(page, owner);
  } finally {
    await browser.close();
  }
});
console.log("n2-growth: части А, Б, В, изоляция, параллельный импорт, срок отмены и доступ в браузере проверены");
