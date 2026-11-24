import assert from "node:assert/strict";
import { authenticate, browserForTest, checkMobile, cleanCabinet, credentials, doubleSubmit, mobileContext, query } from "./local.mjs";
import { demoImage, publicObjectUrl, removeCabinetPhotos, storage } from "./storage.mjs";

const user = credentials("visit");
const browser = await browserForTest();
try {
  const context = await mobileContext(browser);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await authenticate(page, user);
  await page.getByRole("link", { name: "Препараты", exact: true }).click();
  await page.getByLabel("Препарат", { exact: true }).fill("Препарат курса");
  await page.getByLabel("Единица", { exact: true }).fill("шприц");
  await page.getByLabel("Серия партии").fill("B");
  await page.getByLabel("Годен до").fill(query("select glow.business_date() + 365;"));
  await page.getByLabel("Количество", { exact: true }).fill("5");
  await page.getByLabel("Себестоимость единицы, сум").fill("500000");
  await page.getByRole("button", { name: "Записать приход" }).click();
  // «Препараты» (D-038): карточка препарата показывает остаток крупным числом.
  await page.getByTestId("stock-product").filter({ hasText: "Препарат курса" }).getByText("5", { exact: true }).waitFor();
  await checkMobile(page, "stock-440");

  await page.getByRole("link", { name: "Сегодня", exact: true }).click();
  await page.getByRole("link", { name: "Записать клиента" }).click();
  await page.getByLabel("Клиент", { exact: true }).fill("Вымышленная клиентка");
  await page.getByLabel("Услуга", { exact: true }).fill("Процедура курса");
  await page.getByLabel("Время записи", { exact: true }).fill("10:00");
  await page.getByRole("button", { name: "Записать", exact: true }).click();
  await page.getByRole("link", { name: /Вымышленная клиентка/ }).click();

  const file = { name: "demo.png", mimeType: "image/png", buffer: demoImage };
  let upload;
  page.on("response", response => {
    if (response.url().startsWith("http://127.0.0.1:54332/") && response.request().method() === "PUT") upload = response;
  });
  await page.getByLabel("Снять или выбрать фото").setInputFiles(file);
  await page.locator(".ui-notice").getByText(/Фото «До» сохранено — следующее снимем как «После»/).waitFor();
  assert.equal(await page.getByLabel("Тип фото", { exact: true }).inputValue(), "after", "после «до» полоса сама переходит на «после»");
  await page.locator(".toast").getByText("Фото «До» сохранено").waitFor();
  assert.equal(upload?.status(), 200, "Прямой PUT в хранилище");
  const signed = new URL(upload.url());
  assert.equal(signed.searchParams.get("X-Amz-Expires"), "60");
  assert.equal(signed.searchParams.get("X-Amz-SignedHeaders"), "content-length;content-type;host;if-none-match");
  assert.equal((await context.request.put(signed.href, {
    data: demoImage, headers: { "Content-Type": "image/png", "If-None-Match": "*" },
  })).status(), 412, "Повторная запись файла отклонена");
  const path = await page.getByRole("link", { name: "Фото до", exact: true }).getAttribute("href");
  const photoId = path.split("/").at(-1);
  const key = query(`select object_key from glow.photos where id='${photoId}';`);
  assert.ok([403, 404].includes((await fetch(publicObjectUrl(key))).status));
  await page.getByRole("link", { name: "Фото до", exact: true }).click();
  await page.waitForURL(url => url.pathname === path);
  await page.waitForFunction(() => document.querySelector("img")?.naturalWidth === 360);
  await checkMobile(page, "photo-440");
  // Просмотр во весь экран (D-043): закрывается крестиком и возвращает к записи.
  await page.getByRole("button", { name: "Закрыть просмотр" }).click();

  const started = performance.now();
  // Цена свёрнута в «Изменить услугу или цену», если уже известна из записи; без цены раскрыто сразу.
  await page.getByText("Изменить услугу или цену", { exact: true }).waitFor();
  if (!(await page.getByLabel("Цена, сум", { exact: true }).isVisible())) await page.getByText("Изменить услугу или цену", { exact: true }).click();
  await page.getByLabel("Цена, сум", { exact: true }).fill("800000");
  await page.getByLabel("Партия", { exact: true }).selectOption({ label: "Препарат курса · Партия B · 5 шприцев" });
  await page.getByLabel("Количество из партии", { exact: true }).fill("1");
  await page.getByLabel("Получено сейчас, сум").fill("500000");
  await checkMobile(page, "close-440");
  await doubleSubmit(page, page.getByRole("button", { name: "Завершить", exact: true }));
  await page.getByRole("heading", { name: "Приём завершён" }).waitFor();
  const elapsed = (performance.now() - started) / 1000;
  assert.ok(elapsed < 45);
  assert.equal((await page.getByTestId("remaining-debt").textContent()).replace(/\s/g, ""), "300000сум");
  await page.getByText(/Партия B · 1/).waitFor();
  await page.getByRole("link", { name: "Фото до", exact: true }).waitFor();
  await checkMobile(page, "closed-440");
  await page.getByText("Добавить фото после приёма", { exact: true }).click();
  assert.equal(await page.getByLabel("Тип фото", { exact: true }).inputValue(), "after");
  await page.getByLabel("Снять или выбрать фото").setInputFiles(file);
  await page.getByRole("link", { name: "Фото после", exact: true }).waitFor();
  const photoKinds = query(`
    select kind from glow.photos where visit_id is not null and uploaded_at is not null
    and cabinet_id = (select cabinet_id from glow.accounts where email = '${user.email}') order by kind;`);
  assert.equal(photoKinds, "after\nbefore", "Оба фото привязаны к завершённому визиту");
  await page.getByRole("link", { name: "Деньги клиента", exact: true }).click();
  await page.getByText("Платёж или возврат", { exact: true }).click();
  await page.getByLabel("Сумма, сум", { exact: true }).fill("300000");
  await page.getByLabel("Способ оплаты").selectOption("transfer");
  await doubleSubmit(page, page.getByRole("button", { name: "Сохранить платёж" }));
  await page.getByTestId("client-debt").getByText("0 сум", { exact: true }).waitFor();
  const entries = query(`
    select count(*), count(*) filter (where visit_id is not null), sum(amount_sum)
    from glow.payments where cabinet_id = (select cabinet_id from glow.accounts where email = '${user.email}');
    select count(*) from glow.visits where cabinet_id = (select cabinet_id from glow.accounts where email = '${user.email}');
    select count(*) from glow.stock_movements where visit_id is not null
      and cabinet_id = (select cabinet_id from glow.accounts where email = '${user.email}');`);
  assert.equal(entries, "2|1|800000\n1\n1", "Два разных платежа, ровно один визит и одно списание");
  assert.deepEqual(errors, []);
  console.log(`PASS: прямой PUT фото до и после, закрытый просмотр, защита от перезаписи, партия, закрытие за ${elapsed.toFixed(2)} с, частичная оплата и погашение долга без дубликатов на 440 px.`);
} finally {
  await browser.close();
  await removeCabinetPhotos(user.email);
  await cleanCabinet(user.email);
  storage.destroy();
}
