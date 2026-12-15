import assert from "node:assert/strict";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest, checkMobile, cleanCabinet, credentials, doubleSubmit, mobileContext, query } from "./local.mjs";
import { demoImage, publicObjectUrl, removeCabinetPhotos, removeObject, storage } from "./storage.mjs";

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
  await page.locator("#day-bookings").getByRole("link", { name: /Вымышленная клиентка/ }).click();

  const file = { name: "demo.png", mimeType: "image/png", buffer: demoImage };
  let upload;
  page.on("response", response => {
    if (response.url().startsWith("http://127.0.0.1:54332/") && response.request().method() === "PUT") upload = response;
  });
  await page.getByLabel("Снять или выбрать фото").waitFor({state:"attached"});
  await page.waitForLoadState("networkidle");
  await page.context().setOffline(true);
  await page.waitForFunction(()=>!navigator.onLine);
  await page.getByLabel("Снять или выбрать фото").setInputFiles(file);
  await page.getByText(/Снимок остался в открытой форме/).waitFor();
  assert.ok(!upload,"До возврата сети отправки нет");
  await page.context().setOffline(false);
  await page.waitForFunction(()=>navigator.onLine);
  await page.reload({waitUntil:"networkidle"});
  await page.getByText(/Остался незавершённый снимок/).waitFor();
  assert.ok(!upload,"Повтор после перезагрузки только вручную");
  await page.getByRole("button",{name:"Повторить загрузку",exact:true}).click();
  await page.locator(".ui-notice").getByText(/Фото «До» сохранено — следующее снимем как «После»/).waitFor();
  assert.equal(await page.getByLabel("Тип фото", { exact: true }).inputValue(), "after", "после «до» полоса сама переходит на «после»");
  await page.locator(".toast").getByText("Фото «До» сохранено").waitFor();
  assert.equal(upload?.status(), 200, "Прямой PUT в хранилище");
  const signed = new URL(upload.url());
  assert.equal(signed.searchParams.get("X-Amz-Expires"), "60");
  assert.equal(signed.searchParams.get("X-Amz-SignedHeaders"), "content-length;content-type;host;if-none-match");
  assert.equal(await upload.request().headerValue("if-none-match"), "*");
  const preflight = await fetch(signed, { method: "OPTIONS", headers: {
    Origin: base.origin, "Access-Control-Request-Method": "PUT",
    "Access-Control-Request-Headers": "content-type,if-none-match",
  } });
  assert.ok(preflight.ok, "Локальное хранилище принимает OPTIONS");
  assert.ok([base.origin, "*"].includes(preflight.headers.get("access-control-allow-origin")));
  assert.match(preflight.headers.get("access-control-allow-methods") ?? "", /(?:^|,\s*)PUT(?:,|$)/i);
  const allowedHeaders = preflight.headers.get("access-control-allow-headers")?.toLowerCase().split(/,\s*/) ?? [];
  assert.ok(allowedHeaders.includes("*") || ["content-type", "if-none-match"].every(header => allowedHeaders.includes(header)));
  const path = await page.getByRole("link", { name: "Фото до", exact: true }).getAttribute("href");
  const photoId = path.split("/").at(-1);
  const key = query(`select object_key from glow.photos where id='${photoId}';`);
  const uploadKey = decodeURIComponent(signed.pathname).match(/incoming\/[a-f0-9-]+$/)?.[0];
  assert.ok(uploadKey && !uploadKey.endsWith(key), "Браузер пишет только во временный объект");
  try {
    const otherBytes = Buffer.from(demoImage);
    otherBytes[otherBytes.length - 1] ^= 1;
    const replay = await context.request.put(signed.href, {
      data: otherBytes, headers: { "Content-Type": "image/png", "If-None-Match": "*" },
    });
    assert.ok([200, 412].includes(replay.status()));
    const original = await context.request.get("/api/records/photos/" + photoId);
    assert.equal(original.status(), 200);
    assert.deepEqual(await original.body(), demoImage, "Повторный PUT не меняет сохранённое фото");
  } finally {
    await removeObject(uploadKey);
  }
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
  const fullPayment = page.getByRole("group",{name:"Полная оплата приёма"});
  await fullPayment.getByRole("button",{name:/Карта/}).click();
  assert.equal(await page.getByLabel("Способ оплаты").inputValue(),"card");
  assert.equal((await page.getByLabel("Получено сейчас, сум").inputValue()).replace(/\D/g,""),"800000");
  await page.getByLabel("Получено сейчас, сум").fill("500000");
  assert.equal(await fullPayment.count(),0);
  await page.getByLabel("Способ оплаты").selectOption("transfer");
  await page.reload();
  await page.getByText("Вернули несохранённые данные этого приёма.").waitFor();
  assert.equal(await page.getByLabel("Способ оплаты").inputValue(), "transfer", "черновик помнит способ оплаты");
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
  await checkCloseRecovery(browser);
  await checkPhotoRecovery(browser);
} finally {
  await browser.close();
  await removeCabinetPhotos(user.email);
  await cleanCabinet(user.email);
  storage.destroy();
}

async function checkCloseRecovery(browser) {
  await withTestCabinet("visit-recovery", async fixture => {
    const { appointment, batch } = await fixture.inCabinet(async sql => {
      const [{ id: client }] = await sql`insert into glow.clients(name) values ('Учебная клиентка контрольного приёма') returning id`;
      const [{ id: service }] = await sql`insert into glow.services(name, price_sum)
        values ('Вымышленная процедура', 900000) returning id`;
      const [{ id: product }] = await sql`insert into glow.products(name, unit)
        values ('Учебный раствор', 'мл') returning id`;
      const [{ id: batch }] = await sql`insert into glow.batches(product_id, series, expires_on, unit_cost_sum)
        values (${product}, 'УЧ-1', glow.business_date()+10, 100000) returning id`;
      await sql`select glow.stock2_post(${batch}, glow.business_date(), 1000, 'receipt')`;
      const [{ id: appointment }] = await sql`insert into glow.appointments(client_id, service_id, scheduled_on, scheduled_at)
        values (${client}, ${service}, glow.business_date(), '10:00') returning id`;
      return { appointment, batch };
    });

    const context = await mobileContext(browser);
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await authenticate(page, fixture, false);
      await page.setViewportSize({ width: 390, height: 844 });
      const href = `/cabinet/appointments/${appointment}`;
      const submit = target => target.getByRole("button", { name: "Завершить", exact: true });
      await page.goto(href);
      await page.getByLabel("Партия", { exact: true }).selectOption(batch);
      await page.getByLabel("Получено сейчас, сум").fill("500000");
      await page.getByLabel("Способ оплаты").selectOption("transfer");
      await fixture.inCabinet(sql => sql`select glow.stock2_post(${batch}, glow.business_date(), -1000, 'loss')`);
      await page.reload();
      const warning = page.getByText(/Партия из черновика больше недоступна/);
      await warning.waitFor();
      assert.equal(await submit(page).isDisabled(), true, "недоступную партию нельзя пропустить молча");
      assert.equal(await page.getByLabel("Партия", { exact: true }).inputValue(), batch, "выбранная партия не потеряна");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      if (process.env.TEST_SCREENSHOT_DIR) {
        await warning.screenshot({ path: join(process.env.TEST_SCREENSHOT_DIR, "close-missing-batch-390.png"), animations: "disabled" });
      }
      await page.getByLabel("Партия", { exact: true }).selectOption("");
      assert.equal(await submit(page).isDisabled(), false);
      assert.equal(await page.getByLabel("Способ оплаты").inputValue(), "transfer");

      const stale = await context.newPage();
      stale.on("pageerror", error => errors.push(error.message));
      await stale.goto(href);
      await stale.getByLabel("Получено сейчас, сум").fill("700000");
      await stale.getByLabel("Способ оплаты").selectOption("card");

      const keep = page.getByRole("button", { name: "Оставить мои" });
      await keep.waitFor();
      assert.equal(await submit(page).isDisabled(), true);
      await keep.click();
      await submit(page).click();
      await page.locator("[data-sonner-toast]").getByText(/Получено 500\s*000 сум/).waitFor();
      await page.getByRole("heading", { name: "Приём завершён" }).waitFor();
      await stale.getByRole("button", { name: "Проверить приём" }).waitFor();
      assert.equal(await submit(stale).isDisabled(), true);
      await stale.getByRole("button", { name: "Проверить приём" }).click();
      await stale.getByRole("heading", { name: "Приём завершён" }).waitFor();
      const receipt = await stale.getByTestId("received-now").innerText();
      assert.match(receipt, /500\s*000 сум.*перевод/i);

      const [{ visits, payments, amount, method, stock }] = await fixture.inCabinet(sql => sql`select
        (select count(*)::int from glow.visits) as visits,
        (select count(*)::int from glow.payments) as payments,
        (select sum(amount_sum)::text from glow.payments) as amount,
        (select min(method) from glow.payments) as method,
        (select count(*)::int from glow.stock_movements where visit_id is not null) as stock`);
      assert.deepEqual({ visits, payments, amount, method, stock }, {
        visits: 1, payments: 1, amount: "500000", method: "transfer", stock: 0,
      });
      assert.deepEqual(errors, []);
      console.log("PASS: черновик помнит способ оплаты, недоступную партию надо заменить или снять вручную, устаревшая вкладка показывает сохранённую сумму.");
    } finally {
      await context.close();
    }
  });
}

async function checkPhotoRecovery(browser) {
  await withTestCabinet("photo-retry", async fixture => {
    const appointment = await fixture.inCabinet(async sql => {
      const [{ id: client }] = await sql`insert into glow.clients(name) values ('Учебная клиентка · проверка фото') returning id`;
      const [{ id: service }] = await sql`insert into glow.services(name, price_sum)
        values ('Вымышленная процедура для фото', 900000) returning id`;
      await sql`insert into glow.cabinet_prefs(key, value) values ('cabinet-tier', 'pro')`;
      const [{ id }] = await sql`insert into glow.appointments(client_id, service_id, scheduled_on, scheduled_at)
        values (${client}, ${service}, glow.business_date(), '11:00') returning id`;
      return id;
    });

    const context = await mobileContext(browser);
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await authenticate(page, fixture, false);
      await page.setViewportSize({ width: 390, height: 844 });
      const href = `/cabinet/appointments/${appointment}`;
      await page.goto(href);
      const photoBlock = page.getByRole("region", { name: "Фото текущего приёма" });
      const capture = photoBlock.getByLabel("Снять или выбрать фото");
      const retry = photoBlock.getByRole("button", { name: "Повторить загрузку", exact: true });
      const discard = photoBlock.getByRole("button", { name: "Отказаться от повтора", exact: true });
      const angles = photoBlock.getByRole("button", { name: "По ракурсам", exact: true });
      const quick = photoBlock.getByRole("button", { name: "Быстрое фото", exact: true });
      const submit = page.getByRole("button", { name: "Завершить", exact: true });
      const file = { name: "demo.png", mimeType: "image/png", buffer: demoImage };
      let putCount = 0, postCount = 0, failPut = false;

      // Хранилище приняло фото, сервер подтвердил его, а ответ пропал по дороге в браузер.
      await page.route(url => url.port === "54332", async route => {
        if (route.request().method() !== "PUT") return route.continue();
        putCount++;
        if (failPut) return route.abort();
        await route.continue();
      });
      await page.route(url => url.pathname === href, async route => {
        if (route.request().method() === "POST" && ++postCount === 2) {
          const response = await route.fetch();
          assert.ok(response.ok());
          await route.abort();
          return;
        }
        await route.continue();
      });

      await capture.setInputFiles(file);
      await retry.waitFor();
      assert.equal(await angles.isDisabled(), true);
      assert.equal(await submit.isDisabled(), true);
      await page.evaluate(() => { location.hash = "medical-camera"; });
      await retry.waitFor();
      assert.equal(await quick.getAttribute("aria-pressed"), "true", "ссылка не выбрасывает ожидающий кадр");
      await page.getByRole("link", { name: "Завершить загрузку фото", exact: true }).click();
      await page.waitForURL(url => url.hash === "#photo-upload-recovery");
      if (process.env.TEST_SCREENSHOT_DIR) {
        await page.screenshot({ path: join(process.env.TEST_SCREENSHOT_DIR, "photo-retry-390.png"), animations: "disabled" });
      }
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      await retry.click();
      await photoBlock.getByRole("link", { name: "Фото до", exact: true }).waitFor();
      assert.equal(putCount, 1, "при повторе подтверждения файл не загружается заново");
      assert.equal(await angles.isDisabled(), false);
      assert.equal(await submit.isDisabled(), false);
      const [{ count }] = await fixture.inCabinet(sql => sql`select count(*)::int from glow.photos
        where appointment_id = ${appointment} and uploaded_at is not null`);
      assert.equal(count, 1, "потеря ответа не создаёт второе фото");

      // По ракурсам повторяет отправку файла после неудачного PUT.
      await angles.click();
      const angleCapture = photoBlock.getByLabel("Выбрать готовый кадр");
      const angleKind = photoBlock.getByLabel("Тип кадра");
      await angleKind.selectOption("after");
      failPut = true;
      await angleCapture.setInputFiles(file);
      await retry.waitFor();
      assert.equal(await quick.isDisabled(), true);
      assert.equal(await submit.isDisabled(), true);
      failPut = false;
      await retry.click();
      await photoBlock.getByRole("link", { name: "Фото после", exact: true }).waitFor();
      assert.equal(putCount, 3, "после неудачной отправки повтор загружает тот же кадр");

      // Следующий неудачный кадр остаётся до явного отказа от повтора.
      await angleKind.selectOption("control");
      failPut = true;
      await angleCapture.setInputFiles(file);
      await retry.waitFor();
      assert.equal(await angleCapture.isDisabled(), true);
      assert.equal(await submit.isDisabled(), true);
      await discard.click();
      await retry.waitFor({ state: "hidden" });
      assert.equal(await angleCapture.isDisabled(), false);
      assert.equal(await submit.isDisabled(), false);
      assert.equal(await photoBlock.getByRole("link", { name: "Контрольное фото", exact: true }).count(), 0);
      const [discarded] = await fixture.inCabinet(sql => sql`select uploaded_at from glow.photos
        where appointment_id = ${appointment} and kind = 'control'`);
      assert.equal(discarded.uploaded_at, null);
      assert.deepEqual(errors, []);
      console.log("PASS: восстановление загрузки в обоих режимах, подтверждение без второго PUT и явный отказ от повтора на 390 px.");
    } finally {
      await context.close();
    }
  });
}
