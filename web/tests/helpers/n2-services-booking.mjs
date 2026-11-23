import assert from "node:assert/strict";
import { openTestPage } from "../local.mjs";

export async function checkBookingCatalog(page, user) {
  const { client, day, rf } = await user.inCabinet(async sql => {
    const [client] = await sql`insert into glow.clients(name) values ('Клиентка для пробы записи') returning id`;
    const [rf] = await sql`insert into glow.services(name,price_sum,minutes)
      values ('RF-лифтинг',650000,75),('RF',null,null),('RF тест',null,null),('RF-черновик',null,null),
             ('Пилинг лица',200000,30),('Пилинг шеи',180000,45),('Осмотр',0,15) returning id`;
    const [clock] = await sql`select glow.business_date()::text as day`;
    return { client: client.id, day: clock.day, rf: rf.id };
  });
  for (const [time, text, name, price] of [
    ["07:00", "rf", "RF-лифтинг", "650000"], ["08:00", "rf-ЛИФТИНГ", "RF-лифтинг", "650000"],
    ["09:00", "Пилинг", "Пилинг", ""], ["10:00", "Вне прайса", "Вне прайса", ""], ["11:00", "осм", "Осмотр", "0"],
  ]) {
    await openTestPage(page, "/cabinet?client=" + client + "#quick-appointment");
    const form = page.getByRole("dialog", { name: "Записать клиента" });
    await form.getByLabel("Дата записи").fill(day);
    await form.getByLabel("Время записи").fill(time);
    await form.getByLabel("Услуга", { exact: true }).fill(text);
    await form.getByRole("button", { name: "Записать", exact: true }).click();
    await page.waitForURL(url => url.pathname === "/cabinet" && url.searchParams.get("day") === day && !url.hash);
    const [appointment] = await user.inCabinet(sql => sql`select a.id, a.service_id, s.name from glow.appointments a
      join glow.services s on s.id=a.service_id where a.client_id=${client} and a.scheduled_on=${day} and a.scheduled_at=${time}`);
    assert.ok(appointment, "Запись сохранена");
    assert.equal(appointment.name, name);
    if (name === "RF-лифтинг") assert.equal(appointment.service_id, rf);
    await openTestPage(page, "/cabinet/appointments/" + appointment.id);
    assert.equal(await page.locator("input[name=price]").inputValue(), price);
    const warning = page.getByText("Услуга не из прайса — укажите цену", { exact: true });
    if (!price) {
      await warning.waitFor();
      await page.getByLabel("Цена, сум", { exact: true }).fill("200000");
    }
    await warning.waitFor({ state: "hidden" });
    if (time === "07:00") {
      await page.getByText("Изменить услугу или цену", { exact: true }).click();
      await page.getByLabel("Услуга", { exact: true }).fill("Особая процедура");
      await page.getByLabel("Цена, сум", { exact: true }).fill("");
      await warning.waitFor();
      await page.reload();
      await warning.waitFor();
      await page.getByLabel("Цена, сум", { exact: true }).fill("300000");
      await warning.waitFor({ state: "hidden" });
    }
  }
}
