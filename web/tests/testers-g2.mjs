import assert from "node:assert/strict";
import { openTestPage, authenticate, base, browserForTest, checkMobile, cleanCabinet, credentials, mobileContext, query } from "./local.mjs";

/* Находки тестировщиков T1–T3, исправленные в чате G (G2):
   отмена записи и «не пришла», дата визита задним числом, закрытие будущей записи с подтверждением,
   переплата с подтверждением, отмена платежа — не возврат, будущее в «Финансах» закрыто. */
const user = credentials("g2");
const browser = await browserForTest();
const today = query("select glow.business_date();");
const shift = days => query(`select glow.business_date() + ${days};`);

async function book(page, name, day, time) {
  await openTestPage(page, `/cabinet?day=${day}`);
  await page.getByRole("link", { name: "Записать клиента" }).first().click();
  await page.getByLabel("Клиент", { exact: true }).fill(name);
  await page.getByLabel("Услуга", { exact: true }).fill("Проверочная процедура");
  await page.getByLabel("Дата записи").fill(day);
  await page.getByLabel("Время записи").fill(time);
  await page.getByRole("button", { name: "Записать", exact: true }).click();
  await page.waitForURL(url => url.searchParams.get("day") === day);
  const appointments = page.locator("#day-bookings");
  const row = appointments.locator("a.appt").filter({ hasText: name }).first();
  await row.waitFor({ state: "attached" });
  const closed = appointments.locator(":scope > details:not([open]) > summary");
  if (await closed.count()) await closed.click();
  await row.click();
  if (day > today) {
    const future = page.getByRole("region", { name: "Будущая запись" });
    await future.waitFor();
    assert.equal(await page.locator("#finish").count(), 0, "у будущей записи форма закрыта до явного действия");
    await future.getByRole("link", { name: "Открыть приём" }).click();
  }
  await page.getByRole("region", { name: "Закрытие приёма" }).waitFor();
}

async function close(page, price, received = "") {
  const finish = page.getByRole("region", { name: "Закрытие приёма" });
  const priceField = finish.getByLabel("Цена, сум", { exact: true });
  if (!(await priceField.isVisible())) await finish.getByText("Изменить услугу или цену").click();
  await priceField.fill(price);
  if (received) await finish.getByLabel("Получено сейчас, сум").fill(received);
  return finish;
}

try {
  const context = await mobileContext(browser);
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await authenticate(page, user);
  const cabinetId = query(`select cabinet_id from glow.accounts where email = '${user.email}';`);

  // 1. Отмена записи: уходит из расписания в отдельный список, остаётся в карточке, возвращается.
  await book(page, "Отмена Проверочная", today, "11:00");
  await page.getByText("Отменить запись", { exact: true }).first().click();
  await page.getByRole("button", { name: "Отменить запись" }).click();
  await page.getByRole("heading", { name: "Запись отменена" }).waitFor();
  await openTestPage(page, "/cabinet");
  await page.locator(".appts-dropped").getByText("Отменена").waitFor();
  assert.equal(await page.locator(".appts .appt").count(), 0, "отменённая не стоит в расписании");
  await checkMobile(page, "g2-cancelled-440");
  await page.locator(".appts-dropped a").first().click();
  await page.getByRole("button", { name: "Вернуть запись" }).click();
  await page.getByRole("region", { name: "Закрытие приёма" }).waitFor();
  // «Не пришла».
  await page.getByText("Отменить запись", { exact: true }).first().click();
  await page.getByRole("button", { name: "Клиент не пришёл" }).click();
  await page.getByRole("heading", { name: "Клиент не пришёл" }).waitFor();
  assert.equal(query(`select a.status from glow.appointments a join glow.clients c on c.id = a.client_id
    where c.cabinet_id = '${cabinetId}' and c.name = 'Отмена Проверочная';`), "no_show");

  // 2. Запись в прошлом закрывается датой записи (T3-01).
  const past = shift(-3);
  await book(page, "Прошлая Проверочная", past, "12:00");
  await close(page, "200000", "200000");
  await page.getByRole("button", { name: "Завершить", exact: true }).click();
  await page.getByRole("region", { name: "Приём завершён" }).waitFor();
  assert.equal(query(`select v.visited_on from glow.visits v join glow.clients c on c.id = v.client_id
    where c.cabinet_id = '${cabinetId}' and c.name = 'Прошлая Проверочная';`), past);

  // 3. Будущая запись — только с подтверждением, визит сегодняшним днём (T3-03).
  await book(page, "Будущая Проверочная", shift(4), "13:00");
  const finish = await close(page, "300000");
  await finish.getByText(/ещё не наступила/).waitFor();
  await finish.getByLabel("Да, приём был сегодня").check();
  // Переплата в 1 000 раз — с подтверждением (T3-04).
  await finish.getByLabel("Получено сейчас, сум").fill("300000000");
  await finish.getByText(/больше цены/).waitFor();
  const confirmOver = finish.getByLabel("Да, излишек — в аванс");
  await confirmOver.check();
  await finish.getByLabel("Получено сейчас, сум").fill("301000000");
  assert.equal(await confirmOver.isChecked(), false, "после правки переплату подтверждают заново");
  await finish.getByLabel("Получено сейчас, сум").fill("300000000");
  await confirmOver.check();
  await page.getByRole("button", { name: "Завершить", exact: true }).click();
  await page.getByRole("region", { name: "Приём завершён" }).waitFor();
  assert.equal(query(`select v.visited_on from glow.visits v join glow.clients c on c.id = v.client_id
    where c.cabinet_id = '${cabinetId}' and c.name = 'Будущая Проверочная';`), today);

  // 4. Отмена ошибочного платежа — не возврат (T1 № 3, T3-14): «Поступления» и «Возвраты» без неё.
  const client = query(`select id from glow.clients where cabinet_id = '${cabinetId}' and name = 'Прошлая Проверочная';`);
  const payment = query(`select id from glow.payments where cabinet_id = '${cabinetId}' and client_id = '${client}';`);
  query(`insert into glow.payments (cabinet_id, client_id, amount_sum, method, kind, recorded_on, reversal_of, note)
    values ('${cabinetId}', '${client}', 200000, 'cash', 'refund', glow.business_date(), '${payment}', 'Обратная запись');`);
  assert.equal(query(`select receipts || '|' || refunds || '|' || cash from glow.finance_totals('${past}', glow.business_date(), '${client}');`), "0|0|0");

  // 5. Будущее закрыто и адресом (T1 № 2): «по» обрезается до сегодня, «с» в будущем — понятная ошибка.
  await openTestPage(page, `/cabinet/finances?p=custom&from=${today.slice(0, 8)}01&to=${shift(40)}`);
  await page.getByTestId("compare-line").waitFor();
  assert.ok(!(await page.getByTestId("compare-line").textContent()).includes("разной длины"), "период обрезан по сегодня");
  await openTestPage(page, `/cabinet/finances?p=custom&from=${shift(10)}&to=${shift(20)}`);
  await page.getByText("Период ещё не наступил").waitFor();
  // Подпись сравнения целого месяца — датами, а не «Сравнение с Октябрь» (T1 № 9).
  await openTestPage(page, "/cabinet/finances?p=last-month");
  assert.match(await page.getByTestId("compare-line").textContent(), /^Сравнение с 1–\d+ [а-я]+/);

  // 6. Круг G4. «Всё время» — без сравнения (T1-20).
  await openTestPage(page, "/cabinet/finances?p=all");
  assert.equal(await page.getByTestId("compare-line").textContent(), "Сравнение выключено");
  // Потерянная сессия — понятная строка на «Входе» (Т3-17); выход кнопкой её не показывает.
  const lost = await browser.newContext({ baseURL: base.href });
  await lost.addCookies([{ name: "glow_session", value: "0".repeat(64), url: base.href }]);
  const lostPage = await lost.newPage();
  await lostPage.goto("/cabinet");
  await lostPage.waitForURL(/\/login\?expired=1/);
  await lostPage.getByText("Вы вышли из кабинета").waitFor();
  await lost.close();
  const fresh = await browser.newContext({ baseURL: base.href });
  const freshPage = await fresh.newPage();
  await freshPage.goto("/cabinet");
  await freshPage.waitForURL(/\/login$/);
  assert.equal(await freshPage.getByText("Вы вышли из кабинета").count(), 0, "без входа — без строки о выходе");
  await fresh.close();

  assert.deepEqual(errors, []);
  await context.close();
  console.log("Находки тестировщиков (G2): проверки пройдены.");
} finally {
  await browser.close();
  await cleanCabinet(user.email);
}
