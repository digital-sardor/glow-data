// Деньги: потолок одной операции 1 млрд (D-027) и возврат больше аванса только с подтверждением (D-025).
// Плюс подсказка существующего клиента в быстрой записи (находка U № 1) — чтобы не плодить дубли.
import assert from "node:assert/strict";
import { authenticate, browserForTest, checkAmounts, cleanCabinet, credentials, mobileContext, query } from "./local.mjs";

const user = credentials("money");
const browser = await browserForTest();
try {
  const page = await (await mobileContext(browser)).newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await authenticate(page, user);
  const cabinetId = query(`select cabinet_id from glow.accounts where email = '${user.email}';`);
  // Новый кабинет: лента «Начните за 5 шагов» (D-032), ни один шаг ещё не отмечен.
  await page.goto("/cabinet");
  const steps = page.getByTestId("first-steps");
  await steps.getByText("Начните за 5 шагов").waitFor();
  assert.match(await steps.locator(".first-steps-count").innerText(), /0 из 5/);
  await page.getByRole("link", { name: "Клиенты", exact: true }).click();
  await page.getByRole("link", { name: "Новый клиент" }).click();
  await page.getByLabel("Имя клиента").fill("Вымышленная клиентка возврата");
  await page.getByRole("button", { name: "Добавить клиента" }).click();
  await page.getByRole("heading", { name: "Вымышленная клиентка возврата" }).waitFor();
  const clientUrl = page.url();

  // Неверное число можно исправить, но оно не должно стать другим числом в платеже.
  await page.getByRole("tab", { name: "Расчёты" }).click();
  await page.getByText("Платёж или возврат", { exact: true }).click();
  const amount = page.getByLabel("Сумма, сум", { exact: true });
  await amount.pressSequentially("999999999999999999");
  assert.equal((await amount.inputValue()).replace(/\s/g, ""), "999999999999999999");
  assert.equal(await amount.evaluate(el => el.validity.valid), false);
  assert.equal(await page.locator('#payment input[name="amount"]').inputValue(), "");
  await page.getByRole("alert").filter({ hasText: "Одна операция — не больше 1 000 000 000 сум" }).waitFor();
  await amount.fill("10000000000");
  await amount.blur();
  assert.equal(await amount.evaluate(el => el.validity.valid), false, "11 цифр нельзя обрезать до миллиарда");
  assert.equal(await page.locator('#payment input[name="amount"]').inputValue(), "");
  for (const broken of ["1..500", "1.000,000", "1,2", "2.50", "сум", "1,000.00", "5.000000"]) {
    await amount.fill(broken);
    assert.equal(await amount.evaluate(el => el.validity.valid), false, broken);
    assert.equal(await page.locator('#payment input[name="amount"]').inputValue(), "");
  }
  for (const correct of ["1 500 000 сум", "1.500.000", "1,500,000"]) {
    await amount.fill(correct);
    assert.equal(await page.locator('#payment input[name="amount"]').inputValue(), "1500000");
  }
  await amount.fill("1000000000");
  assert.equal((await amount.inputValue()).replace(/\s/g, ""), "1000000000");

  // Оплачено 200 000, из них начислено 100 000: доступный возврат больше аванса.
  await amount.fill("200000");
  await page.getByRole("button", { name: "Сохранить платёж" }).click();
  await checkAmounts(page, { "client-advance": 200000 });
  await page.getByText("Корректировка начисления", { exact: true }).click();
  await page.getByLabel("Сумма корректировки, сум").fill("100000");
  await page.getByLabel("Причина корректировки").fill("Учебное начисление");
  await page.getByRole("button", { name: "Записать корректировку" }).click();
  await checkAmounts(page, { "client-advance": 100000 });
  await page.goto(clientUrl);
  await page.getByRole("tab", { name: "Расчёты" }).click();
  await page.getByText("Платёж или возврат", { exact: true }).click();
  await page.getByLabel("Операция", { exact: true }).selectOption("refund");
  await page.getByLabel("Сумма, сум", { exact: true }).fill("999999999");
  await page.locator("#refund-limit").filter({ hasText: /Можно вернуть до 200\s000 сум/ }).waitFor();
  assert.equal(await page.getByRole("checkbox", { name: "Да, вернуть больше аванса" }).count(), 0);
  // Даже при подставленном подтверждении серверная форма возвращает ошибку; журнал сохраняет только поступление.
  await page.locator("#payment form").evaluate(form => {
    const confirm = document.createElement("input");
    Object.assign(confirm, { name: "confirmOver", value: "on", type: "hidden" });
    form.append(confirm);
  });
  await page.getByRole("button", { name: "Сохранить платёж" }).click();
  await page.locator("#payment .form-actions").getByText(/Можно вернуть до 200\s000 сум/).waitFor();
  assert.equal(await page.locator("#payment").getByText(/Можно вернуть до/).count(), 1);
  await page.locator("#payment input[type=hidden][name=confirmOver]").evaluate(node => node.remove());
  await page.getByLabel("Сумма, сум", { exact: true }).fill("150000");
  await page.getByRole("alert").filter({ hasText: "Возврат больше аванса на 50 000 сум" }).waitFor();
  await page.getByRole("button", { name: "Сохранить платёж" }).click();
  const box = page.getByRole("checkbox", { name: "Да, вернуть больше аванса" });
  assert.equal(await box.evaluate(node => node.validity.valueMissing), true, "без флажка форма не уходит");
  assert.equal(query(`select count(*) from glow.payments p join glow.clients c on c.id = p.client_id
    where c.cabinet_id = '${cabinetId}' and c.name = 'Вымышленная клиентка возврата' and p.kind = 'refund';`), "0");
  await box.check();
  await page.getByLabel("Сумма, сум", { exact: true }).fill("170000");
  assert.equal(await box.isChecked(), false, "другая сумма требует нового согласия");
  await page.getByLabel("Сумма, сум", { exact: true }).fill("150000");
  await box.check();
  await page.getByRole("button", { name: "Сохранить платёж" }).click();
  await checkAmounts(page, { "client-debt": 50000 });

  // Быстрая запись: при вводе имени видно существующего клиента, выбор не создаёт дубль.
  await page.goto("/cabinet#quick-appointment");
  const sheet = page.getByRole("dialog", { name: "Записать клиента" });
  await sheet.getByLabel("Клиент", { exact: true }).fill("клиентка возв");
  await sheet.getByRole("option", { name: /Вымышленная клиентка возврата/ }).click();
  await sheet.getByText("Выбран существующий клиент").waitFor();
  await sheet.getByLabel("Время записи").fill("10:00");
  await sheet.getByRole("button", { name: "Записать", exact: true }).click();
  // До начала приёма карточка «Сейчас» тоже содержит это имя и ведёт к клиенту.
  // Проверяем именно строку созданной записи, независимо от времени запуска.
  await page.waitForURL(url => url.searchParams.has("booked"));
  const bookedId = new URL(page.url()).searchParams.get("booked");
  const booking = page.locator("#day-bookings").getByRole("link", { name: /Вымышленная клиентка возврата/ });
  await booking.waitFor();
  assert.equal(await booking.getAttribute("href"), "/cabinet/appointments/" + bookedId);
  assert.equal(query(`select count(*) from glow.clients
    where cabinet_id = '${cabinetId}' and name = 'Вымышленная клиентка возврата';`), "1", "дубля нет");
  await page.locator("[data-sonner-toast]").getByText(/Записана: Вымышленная клиентка возврата.*10:00/).waitFor();

  // Закрытие приёма: черновик переживает перезагрузку (U № 8), цена 0 — только с подтверждением (U № 3).
  const nextStep = steps.locator('[aria-current="step"]');
  assert.equal(await nextStep.getByRole("link",{name:"Открыть запись"}).getAttribute("href"),"/cabinet/appointments/"+bookedId);
  await nextStep.getByRole("link",{name:"Открыть запись"}).click();
  await page.waitForURL(url => url.pathname === "/cabinet/appointments/" + bookedId);
  const appointmentId = new URL(page.url()).pathname.split("/").at(-1);
  assert.match(appointmentId, /^[a-f0-9-]{36}$/);
  if (!(await page.getByLabel("Цена, сум", { exact: true }).isVisible())) await page.getByText("Изменить услугу или цену", { exact: true }).click();
  await page.getByLabel("Услуга", { exact: true }).fill("Вымышленная консультация");
  await page.getByLabel("Цена, сум", { exact: true }).fill("0");
  await page.getByLabel("О чём договорились дальше").fill("Вымышленная договорённость из черновика");
  await page.getByRole("alert").filter({ hasText: "Цена 0 сум — приём бесплатный?" }).waitFor();
  await page.reload();
  await page.getByText("Вернули несохранённые данные этого приёма.").waitFor();
  assert.equal(await page.getByLabel("О чём договорились дальше").inputValue(), "Вымышленная договорённость из черновика");
  const free = page.getByRole("checkbox", { name: "Да, приём бесплатный" });
  await page.getByRole("button", { name: "Завершить", exact: true }).click();
  assert.equal(await free.evaluate(node => node.validity.valueMissing), true, "цена 0 без подтверждения не уходит");
  assert.equal(query(`select count(*) from glow.visits v join glow.clients c on c.id = v.client_id
    where c.cabinet_id = '${cabinetId}' and c.name = 'Вымышленная клиентка возврата';`), "0");
  await free.check();
  await page.getByRole("button", { name: "Завершить", exact: true }).click();
  // Итог уже на экране («Приём завершён»), поэтому всплывающего сообщения нет (D-043).
  await page.getByRole("region", { name: "Приём завершён" }).waitFor();
  const result = query(`select count(v.id) || '|' || coalesce(sum(ch.amount_sum), 0)
    from glow.visits v join glow.charges ch on ch.visit_id = v.id
    where v.cabinet_id = '${cabinetId}' and v.appointment_id = '${appointmentId}';`);
  assert.equal(result, "1|0", "бесплатный приём закрыт один раз с нулевой суммой");
  await page.waitForTimeout(600);
  assert.equal(await page.locator(".toast").filter({ hasText: "Приём завершён" }).count(), 0, "сообщение не повторяет итог");
  assert.equal(await page.evaluate(key => localStorage.getItem(key), `glow-close-draft:${appointmentId}`), null, "черновик стёрт");
  await page.goto("/cabinet");
  assert.match(await steps.locator(".first-steps-count").innerText(), /3 из 5/, "клиент, приём и договорённость отмечены сами");
  assert.equal(await nextStep.getByRole("link").getAttribute("href"),"/cabinet/finances");
  // «Скрыть ленту» — вместо блока строка «Первые шаги 3 из 5», по ней лента раскрывается снова.
  await steps.getByRole("button", { name: /Скрыть ленту/ }).click();
  await page.getByTestId("first-steps-line").filter({ hasText: "3 из 5" }).waitFor();
  assert.equal(await steps.count(), 0, "большой блок скрыт");
  await page.getByTestId("first-steps-line").click();
  await steps.getByText("Начните за 5 шагов").waitFor();

  assert.deepEqual(errors, []);
  console.log("PASS: потолок 1 млрд в поле, возврат больше аванса с подтверждением, подсказка существующего клиента без дубля, лента шагов, черновик и цена 0 при закрытии приёма.");
} finally {
  await browser.close();
  await cleanCabinet(user.email);
}
