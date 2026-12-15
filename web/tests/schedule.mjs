import assert from "node:assert/strict";
import { join } from "node:path";
import { authenticate, browserForTest, checkMobile, cleanCabinet, credentials, doubleSubmit, mobileContext } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";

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
  const appointment = page.locator("#day-bookings").getByRole("link", { name: new RegExp(name) });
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
  await page.locator("#agreements").getByText("Написать после процедуры", { exact: true }).waitFor();
  await checkMobile(page, "client-440");
  await page.getByRole("link", { name: "Сегодня", exact: true }).click();
  await page.waitForURL(url => url.pathname === "/cabinet");
  const followups = page.getByRole("region", { name: "Договорённости" });
  await followups.waitFor();
  const closed = followups.locator(":scope > details:not([open]) > summary");
  if (await closed.count()) await closed.click();
  await followups.getByText(/Написать после процедуры/).waitFor();
  await followups.getByRole("button", { name: "Отметить выполненным" }).click();
  await page.getByText("Открытых договорённостей пока нет.").waitFor();
  assert.deepEqual(errors, []);
  console.log(`PASS: запись и новый клиент за ${elapsed.toFixed(2)} с, перенос, карточка и договорённость на ${page.viewportSize().width} px.`);
  await checkQuickBooking(browser);
} finally {
  await browser.close();
  await cleanCabinet(user.email);
}

async function checkQuickBooking(browser) {
  await withTestCabinet("quick-booking", async fixture => {
    const { date, anotherDay, client } = await fixture.inCabinet(async sql => {
      const [{ date, another_day, previous }] = await sql`select (glow.business_date() + 130)::text as date,
        (glow.business_date() + 131)::text as another_day,
        (glow.business_date() + 129)::text as previous`;
      await sql`insert into glow.cabinet_prefs (key, value) values ('cabinet-tier', 'pro')`;
      await sql`insert into glow.schedule_week (weekday, starts_at, ends_at)
        select weekday, '00:00', '20:00' from generate_series(0, 6) weekday`;
      await sql`insert into glow.services(name,minutes,price_sum) values
        ('Альфа',30,100000),('Бета',30,100000),('Гамма',60,100000),('Уход за лицом',90,100000)`;
      const [{ id }] = await sql`insert into glow.clients (name) values ('Учебная клиентка полуночи') returning id`;
      await sql`insert into glow.appointments (client_id, scheduled_on, scheduled_at, duration_minutes) values
        (${id}, ${previous}, '23:30', 120), (${id}, ${date}, '09:00', 60)`;
      return { date, anotherDay: another_day, client: id };
    });

    const context = await mobileContext(browser);
    try {
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.message));
      await authenticate(page, fixture, false);
      await page.setViewportSize({ width: 390, height: 844 });
      await page.getByRole("link", { name: "Записать клиента", exact: true }).first().click();
      const form = page.getByRole("dialog", { name: "Записать клиента" });
      const slots = form.getByRole("group", { name: "Свободное время в этот день" });
      const submit = form.getByRole("button", { name: "Записать", exact: true });
      await slots.waitFor();
      const service=form.getByLabel("Услуга",{exact:true});
      const suggestions=form.getByRole("group",{name:"Быстрый выбор услуги"});
      await service.fill("litsom");
      await suggestions.getByRole("button",{name:"Уход за лицом"}).click({timeout:5000});
      assert.equal(await service.inputValue(),"Уход за лицом");
      assert.equal(await form.getByRole("button",{name:"90",exact:true}).getAttribute("aria-pressed"),"true");
      await service.fill("");
      const initialDate = await form.getByLabel("Дата записи").inputValue();
      const initialTime = await slots.getByRole("button").first().innerText();

      // Браузер получает ответ о далёкой дате позже выбора даты. В этот момент
      // нельзя показать предыдущие свободные окна или сразу отправить форму.
      let release;
      const delay = new Promise(resolve => { release = resolve; });
      const availabilityPost = url => url.pathname === "/cabinet" && !url.search;
      const hold = async route => {
        if (route.request().method() === "POST") await delay;
        await route.continue();
      };
      await page.route(availabilityPost, hold);
      try {
        await form.getByLabel("Дата записи").fill(date);
        await form.getByText("Проверяем занятость…").waitFor();
        assert.equal(await slots.count(), 0);
        assert.equal(await submit.isDisabled(), true);
      } finally {
        release();
      }

      await slots.getByRole("button", { name: "01:30", exact: true }).waitFor();
      assert.equal(await slots.getByRole("button", { name: "00:00", exact: true }).count(), 0);
      assert.equal(await slots.getByRole("button", { name: "09:00", exact: true }).count(), 0);
      await page.unroute(availabilityPost, hold);
      await form.getByLabel("Время записи").fill("00:30");
      await form.getByText(/23:30–01:30 \(\+1 день\)/).waitFor();
      assert.equal(await submit.isDisabled(), false);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 390);
      if (process.env.TEST_SCREENSHOT_DIR) {
        await form.screenshot({ path: join(process.env.TEST_SCREENSHOT_DIR, "booking-midnight-390.png"), animations: "disabled" });
      }

      const failAvailability = route => route.request().method() === "POST" ? route.abort() : route.continue();
      await page.route(availabilityPost, failAvailability);
      await form.getByLabel("Дата записи").fill(anotherDay);
      await form.getByText("Не удалось проверить занятость. Время можно указать вручную.").waitFor();
      assert.equal(await slots.count(), 0);
      assert.equal(await submit.isDisabled(), false);
      await page.unroute(availabilityPost, failAvailability);
      await form.getByRole("button",{name:"Проверить ещё раз"}).click();
      await slots.waitFor();
      assert.equal(await form.getByLabel("Дата записи").inputValue(),anotherDay);
      assert.equal(await form.getByLabel("Время записи").inputValue(),"00:30");
      const days=form.getByRole("group",{name:"Быстрая смена даты"});
      await days.getByRole("button",{name:"Завтра"}).click();
      const tomorrow=await form.getByLabel("Дата записи").inputValue();
      await days.getByRole("button",{name:"+7 дней"}).click();
      const later=await form.getByLabel("Дата записи").inputValue();
      assert.equal(Date.parse(later)-Date.parse(tomorrow),604800000);
      await form.getByText("Проверяем занятость…").waitFor({state:"hidden"});

      // За время работы с другой датой в исходном дне появилась новая запись.
      await fixture.inCabinet(sql => sql`insert into glow.appointments (client_id, scheduled_on, scheduled_at, duration_minutes)
        values (${client}, ${initialDate}, ${initialTime.trim()}, 60)`);
      await form.getByLabel("Дата записи").fill(initialDate);
      await form.getByText("Проверяем занятость…").waitFor();
      await form.getByText("Проверяем занятость…").waitFor({ state: "hidden" });
      assert.equal(await slots.getByRole("button", { name: initialTime.trim(), exact: true }).count(), 0);

      await form.getByLabel("Дата записи").fill(date);
      await slots.getByRole("button", { name: "01:30", exact: true }).waitFor();

      const name = "Учебная клиентка повторной записи";
      await form.getByLabel("Клиент", { exact: true }).fill(name);
      await form.getByLabel("Время записи").fill("11:30");
      const receipt = `/cabinet?day=${date}&booked=`;
      await doubleSubmit(page, submit, receipt);
      await page.waitForURL(url => url.searchParams.has("booked"));
      await form.waitFor({ state: "hidden" });
      const rows = await fixture.inCabinet(sql => sql`select c.id, count(a.id)::int bookings
        from glow.clients c left join glow.appointments a on a.client_id = c.id where c.name = ${name} group by c.id`);
      assert.equal(rows.length, 1, "повтор не создаёт второго клиента");
      assert.equal(rows[0].bookings, 1, "повтор не создаёт второй записи");

      // Повтор существующего расписания и отдельная запись с тем же временем.
      for (let expected = 1; expected <= 2; expected++) {
        await page.goto(`/cabinet?day=${date}&client=${client}#quick-appointment`);
        await form.getByText("Учебная клиентка полуночи", { exact: true }).waitFor();
        await form.getByLabel("Время записи").fill("11:45");
        await doubleSubmit(page, submit, receipt);
        await form.waitFor({ state: "hidden" });
        const [{ count }] = await fixture.inCabinet(sql => sql`select count(*)::int from glow.appointments
          where client_id = ${client} and scheduled_on = ${date} and scheduled_at = '11:45'`);
        assert.equal(count, expected);
      }
      assert.deepEqual(errors, []);
      console.log("PASS: занятость выбранной даты за пределами календаря, запись через полночь, повтор POST без дублей и намеренное пересечение.");
    } finally {
      await context.close();
    }
  });
}
