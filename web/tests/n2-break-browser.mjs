import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { checkIsolation } from "./helpers/n2-isolation.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";
import { addDays, dayCapacity, hasBookingConflict, monthRange, occupiedIntervals, weekday } from "../features/schedule/time.ts";

const contextOptions = { baseURL: base.href, viewport: { width: 375, height: 812 }, timezoneId: "Asia/Tashkent" };

async function cabinetPage(browser, user) {
  const context = await browser.newContext(contextOptions);
  const page = await context.newPage();
  await authenticate(page, user, false);
  return { context, page };
}

async function sameSubmission(first, second) {
  // Две копии одной открытой формы в двух вкладках используют один ключ операции.
  const key = await first.locator('input[name="key"]').inputValue();
  await second.locator('input[name="key"]').evaluate((input, value) => { input.value = value; }, key);
}

async function saveInBothTabs(tabs, forms, button, path) {
  await Promise.all(tabs.map(async (tab, index) => {
    const [response] = await Promise.all([
      tab.waitForResponse(result => result.request().method() === "POST" && new URL(result.url()).pathname === path),
      forms[index].getByRole("button", { name: button }).click(),
    ]);
    assert.equal(response.status(), 200);
    await response.finished();
  }));
}

test("две вкладки одновременно сохраняют один расход и одну сверку закрытия дня", async () => {
  await withTestCabinet("break-forms", async user => {
    const [clock] = await user.inCabinet(sql => sql`select glow.business_date()::text as day`);
    const browser = await browserForTest();
    try {
      const { context, page } = await cabinetPage(browser, user);
      const second = await context.newPage();
      const tabs = [page, second];
      const expenses = await Promise.all(tabs.map(async (tab, index) => {
        await tab.goto("/cabinet/settings#expenses");
        await tab.locator("#expenses summary").filter({ hasText: "Добавить расход" }).click();
        const form = tab.locator("#expenses form").filter({ has: tab.getByLabel("Сумма расхода") });
        await form.getByLabel("Категория").fill("Учебный расход потока T");
        const amount = form.getByLabel("Сумма расхода");
        if (index === 0) {
          for (const signed of ["-1700", "−1700"]) {
            await amount.fill(signed);
            assert.equal(await form.locator('[name="amount"]').inputValue(), "", "Минус не должен превращаться в расход");
            await form.getByRole("alert").filter({ hasText: /минус|отрицательн|положительн/i }).waitFor();
          }
          await amount.fill("");
          await amount.pressSequentially("-1700");
          assert.equal(await form.locator('[name="amount"]').inputValue(), "", "Набор по одному знаку тоже не создаёт положительную сумму");
          assert.equal(await amount.evaluate(input => input.validity.valid), false);
          await form.getByRole("button", { name: "Сохранить расход" }).dblclick();
          assert.equal(await amount.evaluate(input => input.validity.valid), false, "Повтор не снимает запрет сохранения");
          await amount.fill("1000000001");
          await form.getByRole("alert").filter({ hasText: "не больше 1 000 000 000" }).waitFor();
          assert.equal(await form.locator('[name="amount"]').inputValue(), "");
        }
        await amount.fill("1700");
        await form.getByLabel("Оплачено из наличных кабинета").check();
        return form;
      }));
      await sameSubmission(...expenses);
      await saveInBothTabs(tabs, expenses, "Сохранить расход", "/cabinet/settings");
      const [expense] = await user.inCabinet(sql => sql`select count(*)::int as records,
        sum(amount_sum)::int as amount from glow.expenses`);
      assert.deepEqual(expense, { records: 1, amount: 1700 });

      await Promise.all(tabs.map(tab => tab.goto(`/cabinet?day=${clock.day}#day-cash`)));
      if (!await page.locator("#day-close").count()) {
        assert.notEqual(process.env.N2_BREAK_CLOSE, "1", "Нужен локальный сервер с открытым закрытием дня");
        console.log("Закрытие дня скрыто на этом сервере. Повторы сверки проверяет n2-break-ledgers.mjs.");
        return;
      }
      const cash = await Promise.all(tabs.map(async tab => {
        const disclosure = tab.locator("#day-cash");
        await disclosure.locator("summary").waitFor();
        if (!(await disclosure.evaluate(element => element.open))) await disclosure.locator("summary").click();
        const form = disclosure.locator("form");
        await form.getByLabel("Наличные на начало дня").fill("2000");
        await form.getByLabel("Наличные при пересчёте").fill("300");
        return form;
      }));
      await sameSubmission(...cash);
      await saveInBothTabs(tabs, cash, "Сохранить сверку", "/cabinet");
      const checks = await user.inCabinet(sql => sql`select checked_on::text as day,
        opening_sum::int as opening,expected_sum::int as expected,counted_sum::int as counted from glow.cash_checks`);
      assert.deepEqual([...checks], [{ day: clock.day, opening: 2000, expected: 300, counted: 300 }]);
    } finally {
      await browser.close();
    }
  });
});

test("из двух приёмов на последнюю дробную порцию закрывается один", async () => {
  await withTestCabinet("break-fractional-visit", async user => {
    const f = await user.inCabinet(async sql => {
      const [client, second] = await sql`insert into glow.clients(name)
        values ('Учебный приём T1'),('Учебный приём T2') returning id`;
      const [service] = await sql`insert into glow.services(name,price_sum)
        values ('Вымышленная процедура T',1200000) returning id`;
      const [product] = await sql`insert into glow.products(name,unit)
        values ('Учебный раствор T','мл') returning id`;
      const [batch] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
        values (${product.id},'УЧ-T',glow.business_date()+7,101) returning id`;
      await sql`select glow.stock2_post(${batch.id},glow.business_date(),300,'receipt')`;
      const appointments = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
        values (${client.id},${service.id},glow.business_date(),'10:00'),
          (${second.id},${service.id},glow.business_date(),'11:00') returning id`;
      return { batch: batch.id, appointments: appointments.map(row => row.id) };
    });
    const browser = await browserForTest();
    try {
      const { context, page } = await cabinetPage(browser, user);
      const tabs = [page, await context.newPage()];
      await Promise.all(tabs.map(async (tab, index) => {
        await tab.goto(`/cabinet/appointments/${f.appointments[index]}`);
        await tab.locator('select[name="batch"]').selectOption(f.batch);
        await tab.getByRole("group", { name: "Быстрый выбор расхода" })
          .getByRole("button", { name: "0,3", exact: true }).click();
      }));
      await Promise.all(tabs.map(tab => tab.getByRole("button", { name: "Завершить", exact: true }).click()));
      const outcomes = await Promise.all(tabs.map(async tab => {
        const saved = tab.getByRole("heading", { name: "Приём завершён" });
        const refused = tab.getByText(/В партии недостаточно препарата/);
        await saved.or(refused).waitFor();
        return await saved.isVisible();
      }));
      assert.equal(outcomes.filter(Boolean).length, 1);
      const [result] = await user.inCabinet(sql => sql`select
        (select count(*)::int from glow.visits) as visits,
        (select count(*)::int from glow.charges) as charges,
        (select count(*)::int from glow.stock_movements where visit_id is not null) as uses,
        quantity_milli::int as quantity, value_sum::int as value from glow.stock2_balances where id=${f.batch}`);
      assert.deepEqual(result, { visits: 1, charges: 1, uses: 1, quantity: 0, value: 0 });
    } finally {
      await browser.close();
    }
  });
});

test("смена графика сохраняет записи, перенос на занятое время учитывает пересечение один раз", async () => {
  assert.deepEqual(monthRange("2024-02"), { from: "2024-02-01", to: "2024-02-29" });
  assert.deepEqual(monthRange("2025-02"), { from: "2025-02-01", to: "2025-02-28" });
  const midnight = occupiedIntervals("2024-03-01", [{ date: "2024-02-29", time: "23:45", minutes: 45 }]);
  assert.deepEqual(midnight, [{ start: 0, end: 30 }]);
  assert.equal(dayCapacity({ from: "00:00", to: "01:00" }, midnight).bookedMinutes, 30);
  const overnight = [{ id: "A", date: "2024-02-29", time: "23:45", minutes: 45 }];
  assert.equal(hasBookingConflict("2024-03-01", "00:29", 30, overnight), true);
  assert.equal(hasBookingConflict("2024-03-01", "00:30", 30, overnight), false);
  assert.equal(hasBookingConflict("2024-02-29", "23:45", 45, overnight, "A"), false);
  const nextMonth = [{ id: "B", date: "2024-03-01", time: "00:10", minutes: 45 }];
  assert.equal(hasBookingConflict("2024-02-29", "23:50", 20, nextMonth), false);
  assert.equal(hasBookingConflict("2024-02-29", "23:50", 21, nextMonth), true);

  await withTestCabinet("break-schedule", async user => {
    const f = await user.inCabinet(async sql => {
      const [{ day }] = await sql`select (glow.business_date()+7)::text as day`;
      const [client, other] = await sql`insert into glow.clients(name)
        values ('Учебная запись T'), ('Занятое окно T') returning id`;
      await sql`insert into glow.schedule_week values (glow.current_cabinet(),${weekday(day)},'09:00','18:00')`;
      const [moving, busy] = await sql`insert into glow.appointments(client_id,scheduled_on,scheduled_at,duration_minutes,confirmed_at)
        values (${client.id},${day},'10:00',60,now()), (${other.id},${day},'11:00',60,now()) returning id`;
      return { day, moving: moving.id, busy: busy.id };
    });
    const bookings = () => user.inCabinet(async sql => [...await sql`select id, scheduled_on::text as date,
      to_char(scheduled_at,'HH24:MI') as time, duration_minutes as minutes, confirmed_at is not null as confirmed
      from glow.appointments order by id`]);
    const before = await bookings();
    const browser = await browserForTest();
    try {
      const { page } = await cabinetPage(browser, user);
      await page.goto("/cabinet/settings#schedule-work");
      const newDay = (weekday(f.day) + 1) % 7;
      const days = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
      const week = page.locator("#schedule-work");
      await week.getByRole("button", { name: days[weekday(f.day)], exact: true }).click();
      await week.getByRole("button", { name: days[newDay], exact: true }).click();
      await week.getByRole("button", { name: "Сохранить график" }).click();
      await page.getByText("График сохранён", { exact: true }).waitFor();
      const [movedWeek] = await user.inCabinet(sql => sql`select weekday as day from glow.schedule_week`);
      assert.equal(movedWeek.day, newDay);
      assert.deepEqual(await bookings(), before, "Рабочие дни меняются без редактирования записей");

      await page.goto(`/cabinet/appointments/${f.moving}`);
      await page.getByText("Перенести запись", { exact: true }).click();
      const warning = page.getByText("В это время уже есть запись. Перенести можно и так.");
      assert.equal(await warning.count(), 0, "Исходная запись сама себе не мешает");
      const time = page.getByLabel("Новое время");
      await time.fill("12:00");
      assert.equal(await warning.count(), 0, "Соседние записи могут стоять без промежутка");
      await time.fill("11:30");
      await page.getByText("Нерабочий день. Запись можно сохранить.").waitFor();
      await warning.waitFor();
      await page.getByRole("button", { name: "Перенести", exact: true }).click();
      await page.waitForURL(`**/cabinet?day=${f.day}`);
      const after = await bookings();
      assert.equal(after.length, 2);
      assert.deepEqual(after.find(row => row.id === f.busy), before.find(row => row.id === f.busy));
      assert.deepEqual(after.find(row => row.id === f.moving), {
        id: f.moving, date: f.day, time: "11:30", minutes: 60, confirmed: false,
      });
      assert.deepEqual(occupiedIntervals(f.day, after), [{ start: 660, end: 750 }]);
      assert.deepEqual(occupiedIntervals(addDays(f.day, 1), after), []);
    } finally {
      await browser.close();
    }
  });
});

test("ограничение по кабинету на всех таблицах и вход на новые адреса", async () => {
  await checkIsolation();
  await withTestCabinet("break-routes", user => withTestCabinet("break-routes-other", async other => {
    const f = await user.inCabinet(async sql => {
      const [client] = await sql`insert into glow.clients(name) values ('Учебная закрытая запись T') returning id`;
      const [appointment] = await sql`insert into glow.appointments(client_id,scheduled_on,scheduled_at)
        values (${client.id},glow.business_date(),'10:00') returning id`;
      return { client: client.id, appointment: appointment.id };
    });
    const token = randomBytes(32).toString("hex");
    const browser = await browserForTest();
    try {
      const owner = await cabinetPage(browser, user);
      const outsider = await cabinetPage(browser, other);
      const guest = await browser.newContext(contextOptions);
      const medical = [`/medical/show/${f.client}?course=other`, `/medical/passport/${f.client}`];
      const growth = ["", "/import", "/windows", "/price", "/archive", "/new", "/feedback"]
        .map(section => "/cabinet/growth" + section);
      const privatePaths = ["/cabinet/settings", "/cabinet/settings/services", "/cabinet/retention"];
      for (const path of privatePaths) assert.equal((await owner.context.request.get(path)).status(), 200, path);
      for (const path of [...privatePaths, ...growth, ...medical]) {
        const denied = await guest.request.get(path, { maxRedirects: 0 });
        assert.ok([302, 303, 307, 308].includes(denied.status()), path);
        assert.match(denied.headers().location, /\/login(?:\?|$)/);
      }
      for (const path of [`/api/records/clients/${f.client}`, `/cabinet/appointments/${f.appointment}`]) {
        assert.equal((await owner.context.request.get(path)).status(), 200, path);
        assert.equal((await outsider.context.request.get(path)).status(), 404, path);
      }
      for (const path of medical) assert.equal((await outsider.context.request.get(path)).status(), 404, path);
      if (process.env.N2_BREAK_PASSPORT === "1") {
        assert.equal((await owner.context.request.get(medical[1])).status(), 200, medical[1]);
      }
      for (const context of [owner.context, outsider.context, guest]) {
        for (const path of [`/booking/${token}`, `/review/${token}`, `/api/schedule/${token}.ics`]) {
          assert.equal((await context.request.get(path)).status(), 404, path);
        }
      }
    } finally {
      await browser.close();
    }
  }));
});
