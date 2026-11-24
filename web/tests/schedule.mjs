import assert from "node:assert/strict";
import { authenticate, browserForTest, checkMobile, cleanCabinet, credentials, mobileContext } from "./local.mjs";

const user = credentials("schedule");
const browser = await browserForTest();
try {
  const page = await (await mobileContext(browser)).newPage();
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await authenticate(page, user);
  const name = "Быстрая запись · вымышленный клиент";
  const started = performance.now();
  await page.getByRole("link", { name: "Записать клиента" }).click();
  await page.getByLabel("Клиент", { exact: true }).fill(name);
  await page.getByLabel("Время записи").fill("10:00");
  await page.getByRole("button", { name: "Записать", exact: true }).click();
  const appointment = page.getByRole("link", { name: new RegExp(name) });
  await appointment.waitFor();
  const elapsed = (performance.now() - started) / 1000;
  assert.ok(elapsed < 10, `Быстрая запись за ${elapsed.toFixed(2)} с`);
  await checkMobile(page, "today-440");
  await appointment.click();
  await page.getByRole("heading", { name, exact: true }).waitFor();
  await page.getByText("Перенести запись", { exact: true }).click();
  await page.getByLabel("Новое время").fill("13:30");
  await page.getByRole("button", { name: "Перенести", exact: true }).click();
  await page.getByRole("link", { name: new RegExp(`13:30 · ${name}`) }).click();
  await page.getByRole("link", { name: "Карточка клиента" }).click();
  // «О клиенте» на телефоне свёрнуто (P2) — раскрываем.
  await page.locator("#profile > summary").waitFor();
  if (!(await page.locator("#profile").evaluate(el => el.open))) await page.locator("#profile > summary").click();
  await page.getByText("Редактировать карточку").click();
  await page.getByLabel("Заметки", { exact: true }).fill("Вымышленная заметка");
  await page.getByRole("button", { name: "Сохранить карточку" }).click();
  await page.locator(".client-notes").filter({ hasText: "Вымышленная заметка" }).waitFor();
  await page.getByLabel("О чём договорились").fill("Написать после процедуры");
  await page.getByRole("button", { name: "Добавить договорённость" }).click();
  await page.getByText(/Написать после процедуры/).waitFor();
  await checkMobile(page, "client-440");
  await page.getByRole("link", { name: "Сегодня", exact: true }).click();
  await page.waitForURL(url => url.pathname === "/cabinet");
  const followups = page.getByRole("region", { name: "Кому написать" });
  await followups.waitFor();
  const closed = followups.locator(":scope > details:not([open]) > summary");
  if (await closed.count()) await closed.click();
  await followups.getByText(/Написать после процедуры/).waitFor();
  await followups.getByRole("button", { name: "Отметить выполненным" }).click();
  await page.getByText("Открытых договорённостей пока нет.").waitFor();
  assert.deepEqual(errors, []);
  console.log(`PASS: запись и новый клиент за ${elapsed.toFixed(2)} с, перенос, карточка и договорённость на 440 px.`);
} finally {
  await browser.close();
  await cleanCabinet(user.email);
}
