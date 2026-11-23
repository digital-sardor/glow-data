import assert from "node:assert/strict";
import { authenticate, browserForTest, checkAmounts, checkMobile, cleanCabinet, credentials, mobileContext, query } from "./local.mjs";

const user = credentials("plan");
const browser = await browserForTest();
try {
  const page = await (await mobileContext(browser)).newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await authenticate(page, user);
  await page.getByRole("link", { name: "Клиенты", exact: true }).click();
  await page.getByRole("link", { name: "Новый клиент" }).click();
  await page.getByLabel("Имя клиента").fill("Вымышленная клиентка курса");
  await page.getByRole("button", { name: "Добавить клиента" }).click();
  await page.getByRole("heading", { name: "Вымышленная клиентка курса" }).waitFor();
  const plan = page.getByRole("region", { name: "План процедур" });
  await page.getByRole("tab", { name: "План" }).click();
  await plan.getByText("Создать план", { exact: true }).click();
  await plan.getByLabel("Название плана", { exact: true }).fill("Учебный план");
  await plan.getByRole("button", { name: "Добавить план" }).click();
  await plan.getByRole("heading", { name: "Учебный план · Активный" }).waitFor();

  const today = query("select glow.business_date();");
  const nextDay = query("select glow.business_date() + 1;");
  await plan.getByText("Добавить шаг плана", { exact: true }).click();
  await plan.getByLabel("Услуга шага", { exact: true }).fill("Процедура курса");
  await plan.getByLabel("Окно с", { exact: true }).fill(today);
  await plan.getByLabel("Окно по", { exact: true }).fill(nextDay);
  await plan.getByLabel("Цена-ориентир, сум", { exact: true }).fill("800000");
  await plan.getByLabel("Статус шага", { exact: true }).selectOption("agreed");
  await plan.getByRole("button", { name: "Добавить шаг", exact: true }).click();
  await plan.getByText(/Процедура курса · Согласовано/).waitFor();
  await plan.getByText("Назначить дату", { exact: true }).click();
  await plan.getByRole("button", { name: "Записать на процедуру" }).click();

  await page.getByRole("heading", { name: "Закрытие приёма" }).waitFor();
  assert.equal((await page.getByLabel("Цена, сум", { exact: true }).inputValue()).replace(/\s/g, ""), "800000");
  await page.getByLabel("Получено сейчас, сум").fill("500000");
  await page.getByLabel("Следующий этап", { exact: true }).selectOption("3-4");
  await page.getByRole("button", { name: "Завершить", exact: true }).click();
  await page.getByTestId("finished-step").filter({ hasText: "Шаг 1 · Сделано" }).waitFor();
  await page.getByRole("link", { name: "План клиента" }).click();
  await plan.getByText(/Процедура курса · Сделано/).waitFor();
  await plan.getByText(/Процедура курса · Согласовано/).waitFor();
  await checkMobile(page, "plan-440");

  const clientMoney = page.getByRole("region", { name: "Деньги клиента" });
  await page.getByRole("tab", { name: "Расчёты" }).click();
  await checkAmounts(page, { cash: 500000, revenue: 800000, "client-debt": 300000 });
  await clientMoney.getByText("Корректировка начисления", { exact: true }).click();
  await clientMoney.getByLabel("Сумма корректировки, сум").fill("200000");
  await clientMoney.getByLabel("Причина корректировки").fill("Учебный пересчёт");
  await clientMoney.getByRole("button", { name: "Записать корректировку" }).click();
  await checkAmounts(page, { revenue: 1000000, "client-debt": 500000 });
  const entry = clientMoney.getByRole("listitem").filter({ hasText: "Учебный пересчёт" });
  await entry.getByText("Отменить обратной записью", { exact: true }).click();
  await entry.getByRole("button", { name: "Добавить обратную запись" }).click();
  await checkAmounts(page, { revenue: 800000, "client-debt": 300000 });
  await entry.getByText("Исправлено обратной записью.", { exact: true }).waitFor();

  await page.getByRole("link", { name: "Финансы", exact: true }).click();
  await checkAmounts(page, { receipts: 500000, revenue: 800000, "period-debt": 300000, "after-costs": 800000 });
  await page.getByLabel("По клиенту").selectOption({ label: "Вымышленная клиентка курса" });
  await page.waitForURL(url => url.searchParams.has("client"));
  await page.getByRole("button", { name: /Изменить период/ }).click();
  await page.getByLabel("Период с").fill(today);
  await page.getByLabel("Период по").fill(today);
  await page.getByRole("button", { name: "Применить" }).click();
  await page.waitForURL(url => url.searchParams.get("from") === today);
  await checkAmounts(page, { cash: 500000, "period-debt": 300000 });
  await checkMobile(page, "finances-440");
  const yesterday = query("select glow.business_date() - 1;");
  await page.getByRole("button", { name: /Изменить период/ }).click();
  await page.getByLabel("Период с").fill(yesterday);
  await page.getByLabel("Период по").fill(yesterday);
  await page.getByRole("button", { name: "Применить" }).click();
  await page.waitForURL(url => url.searchParams.get("to") === yesterday);
  await checkAmounts(page, { cash: 0, revenue: 0, "period-debt": 0 });
  assert.deepEqual(errors, []);
  console.log("PASS: план, запись по шагу, отметка выполнения, следующее окно, корректировка и обратная запись, отчёт по диапазону и клиенту на 440 px.");
} finally {
  await browser.close();
  cleanCabinet(user.email);
}
