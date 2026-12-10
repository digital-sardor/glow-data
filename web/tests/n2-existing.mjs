// Поток E (ночь 23→24.11): существующие экраны после сведения с книгой v8 и уровни «Базовая / Pro».
// Свой временный кабинет: два вымышленных клиента и одна партия препарата. Проверяем:
//  — «Клиенты» на ноутбуке: список слева, карточка справа, первый клиент открыт сразу; на телефоне колонки нет;
//  — «Сегодня» на ноутбуке: «Договорённости» во второй колонке, без прокрутки вбок;
//  — базовая версия прячет «Таблицу» и «Доску» клиентов и «Движения» склада, Pro — показывает; сохранённый вид не ломает экран.
import assert from "node:assert/strict";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";

const setTier = (user, tier) => user.inCabinet(sql => sql`
  insert into glow.cabinet_prefs (key, value) values ('cabinet-tier', ${tier})
  on conflict (cabinet_id, key) do update set value = excluded.value`);

await withTestCabinet("existing", async user => {
  await user.inCabinet(async sql => {
    await sql`insert into glow.clients (name, phone) values ('Тестовая Аниса', '+998 90 000-00-01'), ('Тестовая Бахор', '+998 90 000-00-02')`;
    const [product] = await sql`insert into glow.products (name, unit) values ('Тестовый препарат', 'шприц') returning id`;
    const [batch] = await sql`insert into glow.batches (product_id, series, expires_on, unit_cost_sum) values (${product.id}, 'T-1', '2027-08-25', 400000) returning id`;
    await sql`select glow.move_stock(${batch.id}, glow.business_date(), 3)`;
  });
  const browser = await browserForTest();
  try {
    const context = await browser.newContext({ baseURL: base.href, viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const failures = [];
    page.on("pageerror", error => failures.push(error.message));
    await authenticate(page, user, false);
    const noSideScroll = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "прокрутка вбок");

    // Pro (по умолчанию для кабинета без выбора): все виды.
    await setTier(user, "pro");
    await page.goto("/cabinet/clients");
    const views = page.locator(".cl-toolbar .cl-views .cl-view");
    await views.first().waitFor();
    assert.equal(await views.count(), 4, "Pro: четыре вида клиентов");
    const aside = page.locator("aside.cl-aside");
    await aside.waitFor();
    assert.match(await aside.locator("h2").innerText(), /Тестовая/, "карточка справа открыта сразу");
    const [list, side] = await Promise.all([page.locator(".cl-main").boundingBox(), aside.boundingBox()]);
    assert.ok(list && side && side.x >= list.x + list.width, "список слева, карточка справа");
    await noSideScroll();
    await page.goto("/cabinet/stock");
    await page.locator(".st-toolbar .cl-views .cl-view").first().waitFor();
    assert.equal(await page.locator(".st-toolbar .cl-views .cl-view").count(), 4, "Pro: четыре вида склада");

    // «Сегодня» на ноутбуке: «Договорённости» правее записей.
    await page.goto("/cabinet");
    const records = page.locator(".cols-flow > .col:first-child > section").first();
    const agreements = page.locator("#agreements");
    await agreements.waitFor();
    const [r, a] = await Promise.all([records.boundingBox(), agreements.boundingBox()]);
    if (await page.locator("#day-plan").count()) {
      // С «Планом дня» (K, круг 8) раскладка другая: записи, «Договорённости» и план — своя сетка. Проверяем, что блоки не наезжают.
      const apart = r && a && (a.x >= r.x + r.width - 1 || a.y >= r.y + r.height - 1 || r.x >= a.x + a.width - 1);
      assert.ok(apart && a.x + a.width <= 1440, `«Договорённости» не наезжает на записи: ${JSON.stringify({ r, a })}`);
    } else {
      assert.ok(r && a && a.x >= r.x + r.width && Math.abs(a.y - r.y) < 2, `«Договорённости» во второй колонке на одном уровне с записями: ${JSON.stringify({ r, a })}`);
    }
    await noSideScroll();

    // Базовая: «Таблица», «Доска» и «Движения» спрятаны; сохранённый вид «Таблица» показывается карточками.
    await setTier(user, "basic");
    await page.goto("/cabinet/clients?view=table");
    await views.first().waitFor();
    assert.deepEqual(await views.evaluateAll(items => items.map(item => item.getAttribute("title"))), ["Карточки", "До и после"]);
    assert.equal(await page.locator(".cl-table").count(), 0, "таблица в базовой не рисуется");
    await aside.waitFor();
    await page.goto("/cabinet/stock?view=moves");
    await page.locator(".st-toolbar .cl-views .cl-view").first().waitFor();
    assert.equal(await page.locator(".st-toolbar .cl-views .cl-view").count(), 3, "базовая: без «Движений»");
    assert.equal(await page.locator(".st-moves").count(), 0, "лента движений в базовой не рисуется");

    // Телефон: колонки справа нет, строка ведёт в карточку.
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/cabinet/clients");
    await page.locator(".cl-rows a").first().waitFor();
    assert.equal(await aside.count(), 0, "на телефоне просмотра справа нет");
    await noSideScroll();
    assert.deepEqual(failures, []);
    console.log("Существующее: «Клиенты» список слева — карточка справа, «Сегодня» в две колонки, базовая прячет «Таблицу», «Доску» и «Движения».");
  } finally {
    await browser.close();
  }
});
