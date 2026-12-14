import assert from "node:assert/strict";
import { seedControlExample } from "../scripts/control-example.mjs";
import {
  authenticate, browserForTest, checkAmounts, checkMobile, cleanCabinet, credentials, doubleSubmit, mobileContext, query, logout } from "./local.mjs";
import { demoImage, removeCabinetPhotos, storage } from "./storage.mjs";

const owner = credentials("dilnoza");
const stranger = credentials("second");
const browser = await browserForTest();
try {
  const context = await mobileContext(browser);
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const activate = locator => page.viewportSize().width < 768 ? locator.tap() : locator.click();
  const failures = [];
  page.on("pageerror", error => failures.push(error.message));
  const secondContext = await mobileContext(browser);
  await authenticate(await secondContext.newPage(), stranger);
  await secondContext.close();
  await authenticate(page, owner);
  const ids = await seedControlExample(owner.email);
  await page.goto("/cabinet");
  const booking = page.getByRole("link", { name: "10:00 · Дилноза", exact: true });
  await booking.waitFor();
  await checkMobile(page, "01-today-440");

  const started = performance.now();
  await activate(booking);
  const appointmentUrl = `/cabinet/appointments/${ids.appointment}`;
  const previous = page.getByRole("region", { name: "Прошлый визит" });
  await previous.getByText(/Препарат курса · Партия A · 1\s?шприц/).waitFor();
  await activate(previous.getByRole("link", { name: "Фото после · Учебный кадр", exact: true }));
  // На экране приёма теперь есть миниатюры фото, поэтому сначала ждём сам переход.
  await page.waitForURL(url => url.pathname.endsWith(ids.previousPhoto)).catch(() => {});
  await page.waitForFunction(() => document.querySelector("img")?.naturalWidth === 360);
  assert.ok(new URL(page.url()).pathname.endsWith(ids.previousPhoto), "Прошлое фото открывается вторым касанием");
  await checkMobile(page, "02-previous-photo-440");
  await activate(page.getByRole("button", { name: "Закрыть просмотр" }));
  await page.waitForURL("**" + appointmentUrl);

  const capturing = page.getByRole("region", { name: "Фото текущего приёма" });
  assert.equal(await capturing.getByLabel("Тип фото", { exact: true }).inputValue(), "before");
  await capturing.getByLabel("Снять или выбрать фото").setInputFiles({
    name: "dilnoza-before.png", mimeType: "image/png", buffer: demoImage,
  });
  await capturing.getByText(/Фото «До» сохранено/).waitFor();
  const newPhotoPath = await capturing.getByRole("link", { name: "Фото до", exact: true }).getAttribute("href");
  const newPhoto = newPhotoPath.split("/").at(-1);

  const finish = page.getByRole("region", { name: "Закрытие приёма" });
  const closing = performance.now();
  assert.equal((await finish.getByLabel("Цена, сум", { exact: true }).inputValue()).replace(/\s/g, ""), "1000000");
  await finish.getByLabel("Партия", { exact: true }).selectOption({ label: "Препарат курса · Партия B · 5 шприцев" });
  // Без нормы в паспорте услуги количество пустое (F, 24.11: «1 флакон» по умолчанию списывал лишнее) — вводим сами.
  assert.equal(await finish.getByLabel("Количество из партии").inputValue(), "");
  await finish.getByLabel("Количество из партии").fill("1");
  // Аванс гасит долг всегда (находка T1 № 1): форма говорит, сколько спишется, переключателя нет.
  await finish.locator(".advance-line").getByText(/Из аванса спишется\s+1\s000\s000 сум/).waitFor();
  await finish.getByLabel("Следующий этап").selectOption({ label: "Через 3–4 недели" });
  await checkMobile(page, "03-close-440");
  await doubleSubmit(page, finish.getByRole("button", { name: "Завершить", exact: true }));

  const receipt = page.getByRole("region", { name: "Приём завершён" });
  await receipt.getByText(/Препарат курса · Партия B · 1\s?шприц/).waitFor();
  const closeSeconds = (performance.now() - closing) / 1000;
  assert.ok(closeSeconds < 45);
  await checkAmounts(page, { "remaining-advance": 1000000, "remaining-debt": 0 });
  await receipt.getByTestId("finished-step").filter({ hasText: "Шаг 3 · Сделано" }).waitFor();
  await receipt.getByRole("link", { name: "Фото до", exact: true }).waitFor();
  await checkMobile(page, "04-closed-440");
  await activate(receipt.getByRole("link", { name: "План клиента", exact: true }));
  const plan = page.getByRole("region", { name: "План процедур" });
  await plan.getByText(/Процедура курса · Согласовано/).waitFor();
  assert.equal(await plan.getByText(/Процедура курса · Сделано/).count(), 3);
  await activate(page.getByRole("tab", { name: "Расчёты" }));
  await checkAmounts(page, { cash: 4000000, revenue: 3000000, costs: 1300000, "after-costs": 1700000, "client-advance": 1000000 });
  await checkMobile(page, "05-client-plan-440");
  await activate(page.getByRole("link", { name: "Сегодня", exact: true }));
  const followup = page.getByRole("region", { name: "Договорённости" }).locator("li.agree")
    .filter({ hasText: "Дилноза" }).filter({ hasText: "Процедура курса" });
  await followup.waitFor();
  assert.match(await followup.locator(".agree-window").innerText(), /\d+\D*–\D*\d+/);
  assert.equal(query(`select count(*) from glow.agreements a join glow.visits v on v.id = a.visit_id
    where v.appointment_id = '${ids.appointment}' and a.window_from = a.created_on + 21 and a.window_to = a.created_on + 28`), "1");
  const seconds = (performance.now() - started) / 1000;
  assert.ok(seconds < 120, `Шаги 1–5 за ${seconds.toFixed(2)} с`);
  await checkMobile(page, "06-follow-up-440");

  const stats = JSON.parse(query(`
    with closed as (select id from glow.visits where appointment_id = '${ids.appointment}')
    select json_build_object(
      'visits', (select count(*) from closed),
      'charges', (select count(*) from glow.charges where visit_id in (select id from closed)),
      'payments', (select count(*) from glow.payments where client_id = '${ids.client}'),
      'deduction', (select sum(-quantity_delta) from glow.stock_movements where visit_id in (select id from closed)),
      'photoLinked', exists (select from glow.photos where id = '${newPhoto}' and kind = 'before' and visit_id in (select id from closed)),
      'window', (select status = 'agreed' and window_from = glow.business_date() + 21
        and window_to = glow.business_date() + 28 from glow.plan_steps where client_id = '${ids.client}' and position = 4),
      'agreements', (select count(*) from glow.agreements where visit_id in (select id from closed))
    );`));
  assert.deepEqual(stats, { visits: 1, charges: 1, payments: 1, deduction: 1, photoLinked: true, window: true, agreements: 1 });

  const visit = query(`select id from glow.visits where appointment_id = '${ids.appointment}';`);
  const payment = query(`select id from glow.payments where client_id = '${ids.client}';`);
  const photoResponse = await context.request.get(`/api/records/photos/${newPhoto}`, { maxRedirects: 0 });
  assert.equal(photoResponse.status(), 307);
  const shortPhoto = photoResponse.headers().location;
  assert.deepEqual(await (await context.request.get(shortPhoto)).body(), demoImage);
  await logout(page);
  await authenticate(page, stranger, false);

  await activate(page.getByRole("link", { name: "Клиенты", exact: true }));
  await page.getByText("Пока никого.", { exact: true }).waitFor();
  await activate(page.getByRole("link", { name: "Финансы", exact: true }));
  // Пустой кабинет (Чистовик, V-012): одно пустое состояние вместо нулевых плиток — и ни одной суммы первого кабинета.
  await page.getByText("Цифры появятся после первого приёма", { exact: true }).waitFor();
  for (const id of ["receipts", "refunds", "cash", "revenue", "costs", "period-advance", "period-debt"])
    assert.equal(await page.getByTestId(id).count(), 0, `в пустом кабинете нет плитки ${id}`);
  assert.equal(await page.getByText(/4\s000\s000|3\s000\s000|1\s300\s000/).count(), 0, "суммы первого кабинета не видны");
  await checkMobile(page, "07-isolated-finances-440");
  for (const path of [
    `/api/records/clients/${ids.client}`, `/api/records/visits/${visit}`,
    `/api/records/payments/${payment}`, `/api/records/photos/${ids.previousPhoto}`,
    `/api/records/photos/${newPhoto}`, shortPhoto,
    appointmentUrl, `/cabinet/clients/${ids.client}`, `/cabinet/photos/${newPhoto}`,
    `/cabinet/finances?client=${ids.client}`,
  ]) assert.equal((await context.request.get(path, { maxRedirects: 0 })).status(), 404, "Чужая запись недоступна");
  assert.deepEqual(failures, []);
  console.log(`PASS: Дилноза, шаги 1–5 за ${seconds.toFixed(2)} с на ${page.viewportSize().width} px, закрытие ${closeSeconds.toFixed(2)} с. Второй кабинет изолирован. Двойное завершение не задвоило строки.`);
} finally {
  await browser.close();
  await removeCabinetPhotos(owner.email);
  await cleanCabinet(owner.email);
  await cleanCabinet(stranger.email);
  storage.destroy();
}
