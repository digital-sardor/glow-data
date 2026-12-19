// Вечер 23.11 (D-043): чип «через 2 недели», настройки в кабинете, одно сравнение, место сообщения, просмотр фото.
import assert from "node:assert/strict";
import { authenticate, base, browserForTest, cleanCabinet, credentials, mobileContext, query } from "./local.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";

const one = credentials("evening-a"), two = credentials("evening-b");
const browser = await browserForTest();
const cabinetOf = email => query(`select cabinet_id from glow.accounts where email = '${email}';`);
const asCabinet = (cabinetId, sql) => query(`begin; select set_config('glow.cabinet_id', '${cabinetId}', true) \\g /dev/null
  set local role glow_app; ${sql} commit;`);
const prefOf = (email, key) => query(`select coalesce((select value from glow.cabinet_prefs where cabinet_id = '${cabinetOf(email)}' and key = '${key}'), '');`);
async function until(check, what, ms = 8000) {
  const end = Date.now() + ms;
  while (Date.now() < end) { if (check()) return; await new Promise(r => setTimeout(r, 150)); }
  assert.fail(`не дождались: ${what}`);
}
async function login(context, user) {
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  await authenticate(page, user, false);
  return page;
}

let page;
try {
  const phone = await mobileContext(browser);
  page = await phone.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await authenticate(page, one);

  // 7. Подтверждение записи — над нижней панелью и кнопкой «Записать клиента», не поверх них.
  await page.getByRole("link", { name: "Записать клиента" }).click();
  await page.getByLabel("Клиент", { exact: true }).waitFor();
  // Т3-18: курсор сразу в поле «Клиент» — через фокус листа.
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("role")), "combobox", "фокус в поле «Клиент»");
  await page.getByLabel("Клиент", { exact: true }).fill("Вечерняя вымышленная клиентка");
  await page.getByRole("button", { name: "Записать", exact: true }).click();
  const toast = page.locator("[data-sonner-toast]").filter({ hasText: "Записана: Вечерняя вымышленная клиентка" });
  await toast.waitFor();
  const overlap = await toast.evaluate(element => {
    const t = element.getBoundingClientRect();
    return [...document.querySelectorAll(".nav, .dock, .form-actions-dock")].filter(el => {
      const r = el.getBoundingClientRect();
      return r.width && r.height && getComputedStyle(el).position.match(/fixed|sticky/) && r.top < t.bottom && r.bottom > t.top && r.left < t.right && r.right > t.left;
    }).map(el => el.className);
  });
  assert.deepEqual(overlap, [], "сообщение не лежит на панели и закреплённой кнопке");

  // 1. «Через 2 недели»: окно 14–17 дней в договорённости и в плане.
  await page.locator("#day-bookings").getByRole("link", { name: /Вечерняя вымышленная клиентка/ }).click();
  await page.getByRole("heading", { name: "Закрытие приёма" }).waitFor();
  const hintShown = await page.locator(".once-hint").count();
  assert.ok(hintShown >= 1, "одноразовая подсказка показана в первый раз");
  if (!(await page.getByLabel("Цена, сум", { exact: true }).isVisible())) await page.getByText("Изменить услугу или цену", { exact: true }).click();
  await page.getByLabel("Услуга", { exact: true }).fill("Вымышленный уход");
  await page.getByLabel("Цена, сум", { exact: true }).fill("300000");
  await page.getByLabel("Получено сейчас, сум").fill("300000");
  await page.getByRole("radio", { name: "через 2 недели" }).click();
  await page.getByText("Через 2 недели, примерно.").waitFor();
  await page.getByRole("button", { name: "Завершить", exact: true }).click();
  await page.getByRole("region", { name: "Приём завершён" }).waitFor();
  await page.waitForTimeout(600);
  assert.equal(await page.locator(".toast").filter({ hasText: "Приём завершён" }).count(), 0, "итог на экране — без всплывающего сообщения");
  const cab = cabinetOf(one.email);
  const window = query(`select (window_from - glow.business_date())::text || '-' || (window_to - glow.business_date())::text
    from glow.agreements where cabinet_id = '${cab}' order by created_on desc, id desc limit 1;`);
  assert.equal(window, "14-17", "окно «через 2 недели» — 14–17 дней");
  await until(() => prefOf(one.email, "hint:window") === "1", "подсказка «Окно» отмечена в кабинете");

  // 2. Настройки в кабинете: период «Финансов» и «Аналитики», скрытая лента — видны с другого устройства.
  await page.goto("/cabinet/finances?p=7d");
  await page.getByRole("heading", { name: "Финансы" }).waitFor();
  await until(() => prefOf(one.email, "period:finances") === "p=7d", "период «Финансов» записан в кабинет");
  await until(() => prefOf(one.email, "finances-seen") === "1", "шаг «Загляните в „Финансы“» записан в кабинет");
  await page.goto("/cabinet/analytics?p=30d&cmp=custom&cfrom=2026-01-01&cto=2026-01-10");
  await page.getByRole("heading", { name: "Аналитика" }).waitFor();
  await until(() => prefOf(one.email, "period:analytics").includes("p=30d"), "период «Аналитики» записан в кабинет");
  await page.goto("/cabinet");
  await page.getByRole("button", { name: /Скрыть ленту/ }).click();
  await page.getByTestId("first-steps-line").waitFor();
  assert.equal(prefOf(one.email, "steps-hidden"), "1");

  const laptop = await browser.newContext({ baseURL: base.href, viewport: { width: 1440, height: 900 }, locale: "ru-RU", timezoneId: "Asia/Tashkent" });
  const other = await login(laptop, one);
  await other.getByTestId("first-steps-line").waitFor();
  assert.equal(await other.locator(".first-steps").count(), 0, "лента скрыта и на другом устройстве");
  await other.goto("/cabinet/finances");
  await other.waitForURL(url => url.searchParams.get("p") === "7d");
  await other.goto("/cabinet/analytics");
  await other.waitForURL(url => url.searchParams.get("p") === "30d");
  // 4. Один способ сравнения: при разной длине «Аналитика» пишет «% в день», как «Финансы».
  const caption = await other.getByTestId("compare-line").innerText();
  assert.match(caption, /отрезки разной длины.*в среднем за день/);
  const deltas = await other.locator(".an-delta").allInnerTexts();
  assert.ok(deltas.every(text => text.includes("в день") || (/^Было [\d\s]+/.test(text) && !text.includes("%") && !text.includes("раз"))), `проценты «в день»: ${deltas.join(" | ")}`);
  await other.goto("/cabinet/clients");
  await other.getByText("Новые за 30 дней").waitFor();

  // Изоляция: настройки кабинета А не видны кабинету Б и без кабинета.
  const otherPage = await (await mobileContext(browser)).newPage();
  await authenticate(otherPage, two);
  await otherPage.goto("/cabinet/finances");
  await otherPage.getByRole("heading", { name: "Финансы" }).waitFor();
  assert.ok(!otherPage.url().includes("p=7d"), "чужой период не открывается");
  const cabB = cabinetOf(two.email);
  assert.equal(asCabinet(cabB, `select count(*) from glow.cabinet_prefs where key = 'period:finances' and value = 'p=7d';`), "0", "чужие настройки не видны");
  assert.ok(Number(asCabinet(cab, "select count(*) from glow.cabinet_prefs;")) >= 4, "свои настройки видны");
  assert.equal(query("set role glow_app; select count(*) from glow.cabinet_prefs;"), "0", "без кабинета настройки не видны");
  assert.throws(() => asCabinet(cabB, `insert into glow.cabinet_prefs (cabinet_id, key, value) values ('${cab}', 'steps-hidden', '0');`),
    "нельзя записать настройку в чужой кабинет");
  // Запись настройки из браузера: чужой сайт и запрос без входа отклоняются.
  const post = headers => fetch(new URL("/api/prefs", base), { method: "POST", headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify({ key: "steps-hidden", value: "0" }) }).then(r => r.status);
  assert.equal(await post({ origin: "https://evil.example" }), 403, "чужой сайт не пишет настройки");
  assert.equal(await post({ origin: base.origin, host: base.host }), 400, "без входа настройка не пишется");

  // 8. Просмотр фото на временной копии демо: стрелки, подпись, закрытие по Esc.
  await withDemoCabinet("evening", async (user, demoCab) => {
    const client = query(`select client_id from glow.photos where cabinet_id = '${demoCab}' and uploaded_at is not null group by client_id having count(*) > 2 limit 1;`);
    const photo = query(`select p.id from glow.photos p
      left join glow.visits v on v.id=p.visit_id left join glow.appointments a on a.id=p.appointment_id
      where p.client_id='${client}' and p.cabinet_id='${demoCab}' and p.uploaded_at is not null
      order by coalesce(v.visited_on,a.scheduled_on,(p.created_at at time zone 'Asia/Tashkent')::date),
        case p.kind when 'before' then 0 when 'after' then 1 else 2 end,p.angle,p.created_at,p.id limit 1 offset 1;`);
    const viewer = await (await browser.newContext({ baseURL: base.href, viewport: { width: 1440, height: 900 }, locale: "ru-RU", timezoneId: "Asia/Tashkent" })).newPage();
    await authenticate(viewer, user, false);
    let requests=0;
    // Первое обращение перенаправляется на короткую подписанную ссылку.
    // Считаем успешные ответы с изображением, а не 307.
    viewer.on("response",r=>{if(r.status()===200 && new URL(r.url()).pathname==="/api/records/photos/"+photo) requests++});
    await viewer.goto(`/cabinet/photos/${photo}?back=/cabinet/clients/${client}`);
    const dialog = viewer.getByRole("dialog", { name: /^Фото: / });
    await dialog.waitFor();
    const first = await viewer.locator(".pv-caption b").innerText();
    assert.match(first, /^(До|После|Контроль) · .+ · \d{1,2}\s[а-я]+/, `подпись «До · ракурс · дата»: ${first}`);
    assert.ok(await viewer.locator(".pv-slide img:visible").evaluate(img => img.complete && img.naturalWidth > 0), "снимок загружен через сервер");
    await viewer.locator(".pv-loading").waitFor({state:"hidden"});
    await viewer.keyboard.press("ArrowRight");
    await viewer.waitForURL(url => !url.pathname.endsWith(photo));
    await viewer.keyboard.press("ArrowLeft");
    await viewer.waitForURL(url => url.pathname.endsWith(photo));
    await viewer.locator(".pv-slide img:visible").evaluate(img=>img.decode());
    assert.equal(requests,1,"возврат к соседнему снимку не скачивает оригинал повторно");
    const stage = await viewer.locator(".pv-stage").boundingBox();
    await viewer.mouse.dblclick(stage.x + stage.width / 2, stage.y + stage.height / 2);
    await viewer.locator(".pv-stage[data-zoomed]").waitFor();
    await viewer.keyboard.press("0");
    await viewer.keyboard.press("Escape");
    await viewer.waitForURL(`**/cabinet/clients/${client}`);
    // Минус в суммах — знак «−», а не дефис (книга): на всех разделах с деньгами.
    const stockProduct = query(`select id from glow.products where cabinet_id = '${demoCab}' order by name limit 1;`);
    for (const path of ["/cabinet", "/cabinet/clients", `/cabinet/clients/${client}#money`, "/cabinet/stock", `/cabinet/stock?product=${stockProduct}`,
      "/cabinet/finances?p=12m", "/cabinet/analytics?p=12m"]) {
      await viewer.goto(path);
      await viewer.waitForLoadState("networkidle");
      const hyphen = await viewer.evaluate(() => (document.querySelector("main")?.innerText ?? "").match(/(^|[\s(])-\s?\d[\d\s\u00a0,]*\s?(сум|тыс|млн)/m)?.[0] ?? "");
      assert.equal(hyphen, "", `дефис вместо минуса на ${path}: «${hyphen}»`);
    }
    // The first request can already have a short session-bound signature.
    await viewer.route(url=>url.pathname==="/api/records/photos/"+photo,route=>route.abort(),{times:1});
    await viewer.goto(`/cabinet/photos/${photo}?back=/cabinet/clients/${client}`);
    await dialog.waitFor();
    await viewer.getByRole("button",{name:"Повторить",exact:true}).click();
    await viewer.locator(".pv-slide img:visible").evaluate(img=>img.decode());
    await viewer.keyboard.press("Escape");
    // Чужой кабинет фото не открывает.
    await otherPage.goto(`/cabinet/photos/${photo}`);
    assert.equal(await otherPage.getByRole("dialog", { name: /^Фото: / }).count(), 0, "чужое фото не открывается");
    await viewer.context().close();
  });

  assert.deepEqual(errors, []);
  console.log("PASS: «через 2 недели», настройки в кабинете на двух устройствах и их изоляция, «% в день» в «Аналитике», место сообщения, просмотр фото.");
} catch (error) {
  await page?.screenshot({ path: "tmp/evening-fail.png", fullPage: true }).catch(() => {});
  throw error;
} finally {
  await browser.close();
  await cleanCabinet(one.email);
  await cleanCabinet(two.email);
}
