// «Препараты» (D-038): виды, сегменты, поиск, просмотр препарата и прослеживаемость серии.
// Часть 1 — демо-кабинет (если загружен): счётчики и «кому введена» сверяются с базой. Только чтение.
// Часть 2 — два свежих кабинета: пустое состояние, приход, «Приход этого препарата», движения, изоляция.
import assert from "node:assert/strict";
import { openTestPage, authenticate, base, browserForTest, checkMobile, cleanCabinet, credentials, doubleSubmit, mobileContext, query } from "./local.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";

const browser = await browserForTest();
const users = [credentials("stock-a"), credentials("stock-b")];
const errors = [];
const watch = page => page.on("pageerror", error => errors.push(error.message));

try {
  /* ---------- 1. Демо-кабинет ---------- */
  await withDemoCabinet("stock", async (user, demo) => {
    const batches = query(`select b.id, p.name, b.series, coalesce(sum(m.quantity_milli), 0) / 1000.0
      from glow.batches b join glow.products p on p.id = b.product_id left join glow.stock_movements m on m.batch_id = b.id
      where b.cabinet_id = '${demo}' group by b.id, p.name, b.series;`).split("\n").map(line => {
      const [id, name, series, quantity] = line.split("|"); return { id, name, series, quantity: Number(quantity) };
    });
    const context = await browser.newContext({ baseURL: base.href, viewport: { width: 1440, height: 900 }, locale: "ru-RU", timezoneId: "Asia/Tashkent" });
    const page = await context.newPage(); watch(page);
    page.setDefaultTimeout(45000);
    await authenticate(page, user, false);

    // Вид «Партии»: счётчики сегментов «Все / В наличии / Израсходованные» — как в базе.
    await openTestPage(page, "/cabinet/stock?view=batches");
    const chip = id => page.locator(`.cl-segments .chip[data-seg="${id}"] .count`);
    assert.equal(Number(await chip("all").innerText()), batches.length, "все партии");
    assert.equal(Number(await chip("stock").innerText()), batches.filter(b => b.quantity > 0).length, "в наличии");
    const used = batches.filter(b => b.quantity <= 0).length;
    if (used) assert.equal(Number(await chip("used").innerText()), used, "израсходованные");
    // Сводка: остаток на складе — сумма стоимости партий из базы.
    const value = query(`select coalesce(sum(amount_delta_sum), 0) from glow.stock_movements where cabinet_id = '${demo}';`);
    assert.equal((await page.getByTestId("stock-tile-value").locator(".fit-full").innerText()).replace(/\s/g, ""), `${value}сум`);
    // Поиск по серии оставляет одну партию.
    const sample = batches.find(b => b.quantity > 0);
    // Ввод до оживления страницы React не видит (в WebKit страница оживает дольше) — ждём загрузку и повторяем ввод.
    await page.waitForLoadState("networkidle");
    const narrowed = () => page.waitForFunction(() => document.querySelectorAll(".st-table tbody tr").length === 1, null, { timeout: 5000 }).then(() => true, () => false);
    for (let attempt = 0; attempt < 3; attempt++) {
      await page.getByLabel("Поиск по препаратам").fill("");
      await page.getByLabel("Поиск по препаратам").fill(sample.series);
      if (await narrowed()) break;
    }
    assert.equal(await page.locator(".st-table tbody tr").count(), 1, "поиск по серии");
    // Адрес хранит вид и поиск.
    await page.waitForURL(url => url.searchParams.get("view") === "batches" && url.searchParams.get("q") === sample.series);

    // Просмотр препарата: «кому введена» для этой партии — столько приёмов, сколько в базе.
    await page.locator(".st-row-link").first().click();
    const peek = page.getByTestId("stock-peek");
    await peek.waitFor();
    const traced = Number(query(`select count(*) from (select visit_id from glow.stock_movements where batch_id = '${sample.id}' and visit_id is not null
      group by visit_id having sum(quantity_milli) < 0) t;`));
    const card = peek.locator(".st-pb", { hasText: sample.series.replace(/-/g, "‑") });
    if (traced) {
      await card.getByText(/Кому введена/).click();
      assert.equal(await card.locator(".st-trace li").count(), traced, "прослеживаемость серии");
    } else await card.getByText("Ещё никому не вводилась.").waitFor();
    // Остальные виды открываются без ошибок.
    for (const view of ["Препараты", "Сроки", "Движения"]) {
      await page.getByRole("group", { name: "Вид склада" }).getByRole("button", { name: view }).click();
      await page.locator(`.cl-main[data-view]`).waitFor();
    }
    await context.close();
  });

  /* ---------- 2. Свежие кабинеты (телефон) ---------- */
  const context = await mobileContext(browser);
  const page = await context.newPage(); watch(page);
  page.setDefaultTimeout(15000);
  await authenticate(page, users[0]);
  const firstTier = tier => query(`update admin.subscriptions set tier='${tier}'
    where cabinet_id=(select cabinet_id from glow.accounts where email='${users[0].email}') returning tier`);
  assert.equal(firstTier("basic"), "basic");
  query(`insert into admin.flags(cabinet_id,feature,tier) select cabinet_id,'stock2','pro'
    from glow.accounts where email='${users[0].email}'`);
  await openTestPage(page, "/cabinet/stock");
  await page.getByText("Партий пока нет.").waitFor();
  await page.getByLabel("Препарат", { exact: true }).fill("Тестовый филлер 1 мл");
  await page.getByLabel("Единица", { exact: true }).fill("шприц");
  await page.getByLabel("Серия партии").fill("TST-001");
  await page.getByLabel("Годен до").fill(query("select glow.business_date() + 40;"));
  await page.getByLabel("Количество", { exact: true }).fill("3");
  await page.getByLabel("Себестоимость единицы, сум").fill("750000");
  assert.equal(await page.locator('input[name="stockKey"]').count(), 0);
  await doubleSubmit(page, page.getByRole("button", { name: "Записать приход" }));
  assert.equal(query(`select count(*) from glow.stock_movements m join glow.batches b on b.id=m.batch_id
    join glow.accounts a on a.cabinet_id=m.cabinet_id where a.email='${users[0].email}' and b.series='TST-001'`), "1");
  const product = page.getByTestId("stock-product").filter({ hasText: "Тестовый филлер 1 мл" });
  await product.getByText("3", { exact: true }).waitFor();
  // Срок через 40 дней — сегмент «Срок скоро».
  await page.locator('.cl-segments .chip[data-seg="soon"]').getByText("1").waitFor();
  await checkMobile(page, "stock-products-440");
  assert.equal(firstTier("pro"), "pro");
  // Просмотр на телефоне — лист; «Приход этого препарата» подставляет название в форму.
  await product.click();
  const sheet = page.viewportSize().width >= 1100
    ? page.getByRole("complementary", { name: "Препарат: Тестовый филлер 1 мл" })
    : page.getByRole("dialog", { name: "Тестовый филлер 1 мл" });
  await sheet.getByText("Ещё никому не вводилась.").waitFor();
  await sheet.getByRole("link", { name: "Приход этого препарата" }).click();
  await page.waitForURL(url => url.searchParams.get("receive") === "Тестовый филлер 1 мл");
  // Форма прихода при непустом складе — лист по кнопке (O3); после записи лист закрывается.
  const receive = page.getByRole("dialog", { name: "Поступление препарата" });
  await receive.waitFor();
  assert.equal(await receive.getByLabel("Препарат", { exact: true }).inputValue(), "Тестовый филлер 1 мл");
  assert.equal(await receive.getByLabel("Единица", { exact: true }).inputValue(), "шприц");
  await receive.getByLabel("Серия партии").fill("TST-002");
  await receive.getByLabel("Годен до").fill(query("select glow.business_date() + 400;"));
  await receive.getByLabel("Количество", { exact: true }).fill("2");
  await receive.getByLabel("Себестоимость единицы, сум").fill("750000");
  await receive.getByRole("button", { name: "Записать приход" }).click();
  await receive.waitFor({ state: "hidden" });
  await product.getByText("5", { exact: true }).waitFor();
  await page.getByRole("link", { name: "Приход" }).first().click();
  await receive.waitFor();
  await receive.getByRole("button", { name: "Закрыть" }).click();
  await receive.waitFor({ state: "hidden" });
  // Движения: приход виден, правки нет — только обратная запись.
  await openTestPage(page, "/cabinet/stock?view=moves");
  const move = page.locator(".entry", { hasText: "TST" }).first();
  await move.getByText("Приход", { exact: true }).waitFor();
  await move.getByText("Отменить обратной записью").waitFor();
  assert.equal(await move.getByRole("button", { name: /Изменить|Удалить/ }).count(), 0);
  await checkMobile(page, "stock-moves-440");
  for (const view of ["batches", "expiry"]) { await openTestPage(page, `/cabinet/stock?view=${view}`); await checkMobile(page, `stock-${view}-440`); }

  // Изоляция: второй кабинет не видит препарат первого ни на экране, ни поиском.
  const historyPath = "/api/stock/movements";
  const mine = await context.request.get(historyPath);
  assert.equal(mine.status(), 200);
  assert.match(mine.headers()["cache-control"], /no-store/);
  assert.ok((await mine.json()).some(row => row.series === "TST-001"));
  await context.clearCookies();
  assert.equal((await context.request.get("/api/stock/trace")).status(), 404);
  assert.equal((await context.request.get(historyPath)).status(), 404);
  await authenticate(page, users[1]);
  const emptyHistory = await context.request.get(historyPath);
  assert.equal(emptyHistory.status(), 200);
  assert.deepEqual(await emptyHistory.json(), []);
  const emptyTrace = await context.request.get("/api/stock/trace");
  assert.equal(emptyTrace.status(), 200);
  assert.match(emptyTrace.headers()["cache-control"], /no-store/);
  assert.deepEqual(await emptyTrace.json(), []);
  query(`insert into glow.cabinet_prefs (cabinet_id,key,value) select cabinet_id,'cabinet-tier','basic'
    from glow.accounts where email='${users[1].email}' on conflict(cabinet_id,key) do update set value=excluded.value`);
  // Регистрация создаёт подписку. Старая настройка не перекрывает её версию.
  assert.equal((await context.request.get(historyPath)).status(), 200);
  const setSubscriptionTier = tier => query(`update admin.subscriptions set tier='${tier}'
    where cabinet_id=(select cabinet_id from glow.accounts where email='${users[1].email}')
    returning tier`);
  assert.equal(setSubscriptionTier("basic"), "basic");
  assert.equal((await context.request.get(historyPath)).status(), 404);
  assert.equal(setSubscriptionTier("pro"), "pro");
  assert.equal((await context.request.get(historyPath)).status(), 200);
  await openTestPage(page, "/cabinet/stock?q=Тестовый");
  await page.getByText("Партий пока нет.").waitFor();
  assert.equal(await page.getByText("Тестовый филлер 1 мл").count(), 0, "чужой препарат не виден");
  await context.close();

  assert.deepEqual(errors.filter(e => !/__nextjs_original-stack-frames/.test(e)), [], "ошибки на странице");
  console.log("«Препараты»: проверки пройдены.");
} finally {
  await browser.close();
  for (const user of users) await cleanCabinet(user.email);
}
