import { randomUUID } from "node:crypto";
import { visitPayments } from "../lib/visit-payments.ts";
import { estimatedMoney } from "../lib/money-format.ts";
import { simulate } from "../features/profit/scenario.ts";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest, query } from "./local.mjs";

const qa = process.env.TEST_PROFIT_PREVIEW === "1";
const monthUrl = "/cabinet/finances?p=custom&from=2025-11-01&to=2025-11-30";
assert.equal(estimatedMoney(23_165_618), "23,2 млн сум");
const addedWeekday = simulate(Array.from({length: 5}, () => ({weekday: 1, minutes: 0, exception: false, rent: 0})),
  [], 1_000_000, {weekday: 1, mode:"add", start:540, end:1080, pricePercent:0});
assert.deepEqual([addedWeekday.affected, addedWeekday.delta], [5,45_000_000]);
await withTestCabinet("profit-receipt", async user => user.inCabinet(async sql => {
  const [customer] = await sql`insert into glow.clients(name) values ('Учебная клиентка чека') returning id`;
  const [service] = await sql`insert into glow.services(name) values ('Учебная услуга') returning id`;
  async function visit(advance) {
    const [a] = await sql`insert into glow.appointments(client_id,scheduled_on,scheduled_at)
      values(${customer.id},glow.business_date(),'10:00') returning id`;
    const [v] = await sql`select visit_id from glow.close_appointment(${a.id},gen_random_uuid(),glow.business_date(),
      ${service.id},800000,0,null,0,0,'cash',${advance},'')`;
    return v.visit_id;
  }
  const payment = amount => sql`select glow.record_payment(${customer.id},glow.business_date(),${amount},'cash','receipt',gen_random_uuid()) as id`;
  const summary = id => visitPayments(sql, customer.id, id);
  const first = await visit(0);
  const [received] = await payment(300000);
  assert.deepEqual(await summary(first), {paid:0n, method:null, advance:0n, later:300000n, shared:0n, uncertain:false});
  await sql`select glow.reverse_entry('payments',${received.id},glow.business_date())`;
  assert.equal((await summary(first)).later, 0n);
  await payment(1120000);
  const second = await visit(320000);
  assert.equal((await summary(first)).later, 800000n);
  assert.equal((await summary(second)).advance, 320000n);
  const third = await visit(0);
  await payment(300000);
  for (const id of [second, third]) {
    const totals = await summary(id);
    assert.deepEqual([totals.later,totals.shared], [0n,300000n]);
  }
  await payment(980000);
  assert.equal((await summary(second)).later, 480000n);
  assert.equal((await summary(third)).later, 800000n);
}));
await withTestCabinet("promise-debt-only", async user => {
  const fixture = await user.inCabinet(async sql => {
    const [client] = await sql`insert into glow.clients(name) values ('Учебная клиентка с долгом') returning id`;
    const [service] = await sql`insert into glow.services(name) values ('Контрольный приём') returning id`;
    async function visit(price, received, hour) {
      const [appointment] = await sql`insert into glow.appointments(client_id,scheduled_on,scheduled_at)
        values(${client.id},glow.business_date(),${hour}) returning id`;
      await sql`select glow.close_appointment(${appointment.id},gen_random_uuid(),glow.business_date(),
        ${service.id},${price},0,null,0,${received},'transfer',0,'')`;
    }
    await visit(300000, 0, "09:00");
    const due = randomUUID();
    await sql`select glow.promise_transfer(${client.id},300000,glow.business_date(),${due})`;
    await visit(500000, 500000, "16:00");
    const [state] = await sql`select remaining,resolved_on from glow.profit_open_dues d
      join glow.agreements a on a.id=d.agreement_id where d.id=${due}`;
    assert.deepEqual([Number(state.remaining), state.resolved_on], [300000, null]);
    return { client: client.id, due };
  });
  const browser = await browserForTest();
  try {
    const page = await browser.newPage({ baseURL: base.href });
    await authenticate(page, user, false);
    await page.goto("/cabinet/clients/" + fixture.client + "#promises");
    await page.locator("#promises").getByText(/300[\s\u00a0]000/).first().waitFor();
  } finally {
    await browser.close();
  }
  await user.inCabinet(async sql => {
    await sql`select glow.collect_due(${fixture.due},gen_random_uuid(),'transfer')`;
    const due = async () => (await sql`select remaining,resolved_on from glow.profit_open_dues d
      join glow.agreements a on a.id=d.agreement_id where d.id=${fixture.due}`)[0];
    assert.equal(Number((await due()).remaining), 0);
    const [{ id: refund }] = await sql`select glow.record_payment(${fixture.client},glow.business_date(),
      120000,'transfer','refund',gen_random_uuid()) as id`;
    const open = await due();
    assert.deepEqual([Number(open.remaining), open.resolved_on], [120000, null]);
    await sql`select glow.reverse_entry('payments',${refund},glow.business_date())`;
    assert.equal(Number((await due()).remaining), 0);
  });
  console.log("Обещание остаётся после оплаты нового приёма, погашается переводом и открывается после возврата.");
});
await withTestCabinet("profit", async (user) => {
  const fixture = await user.inCabinet(async (sql) => {
    const [client] = await sql`insert into glow.clients(name) values('Учебная клиентка') returning id`;
    const [service] =
      await sql`insert into glow.services(name,minutes,price_sum) values('Процедура курса',60,1000000) returning id`;
    const [app] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${client.id},${service.id},'2025-11-19','10:00') returning id`;
    const [product] =
      await sql`insert into glow.products(name,unit) values('Учебный препарат','шт.') returning id`;
    const [batch] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
      values(${product.id},'B','2030-11-10',500000) returning id`;
    await sql`select glow.move_stock(${batch.id},'2025-11-10',5)`;
    const [visit] = await sql`select * from glow.close_appointment(${app.id},gen_random_uuid(),'2025-11-19',
      ${service.id},1000000,0,${batch.id},1,500000,'cash',0,'')`;
    await sql`insert into glow.schedule_week(weekday,starts_at,ends_at) values(3,'09:00','18:00')`;
    await sql`insert into glow.schedule_exceptions(starts_on,ends_on,kind) values('2025-11-13','2025-11-13','off')`;
    await sql`insert into glow.expense_rules(category,amount_sum,fixed,cadence,starts_on,stopped_on)
      values('Аренда',50000,true,'workday','2025-11-01','2025-12-01'),
      ('Связь',30000,true,'monthly','2025-10-31','2025-12-01')`;
    const [once] =
      await sql`insert into glow.expenses(category,amount_sum,recorded_on) values('Разовый',70000,'2025-11-01') returning id`;
    const [returning] = await sql`insert into glow.clients(name) values('Учебная отмена') returning id`;
    await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at,status)
      values(${returning.id},${service.id},glow.business_date()-1,'10:00','cancelled')`;
    const [booked] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${client.id},${service.id},glow.business_date(),'18:00') returning id`;
    return {
      booked: booked.id,
      entry: once.id,
      client: client.id,
      visit: visit.visit_id,
      appointment: app.id,
      service: service.id,
      product: product.id,
      batch: batch.id,
    };
  });
  const post = (sql) =>
    sql`select glow.post_expenses('2025-11-01',array['2025-11-06','2025-11-20','2025-11-27']::date[],'2025-11-30')`;
  await Promise.all([user.inCabinet(post), user.inCabinet(post)]);
  await user.inCabinet(
    (sql) => sql`select glow.post_expenses('2025-11-01',array['2025-11-13']::date[],'2025-11-30')`
  );
  const cancel = (sql) => sql`select glow.reverse_expense(${fixture.entry},'2025-11-05') as id`;
  const reversals = await Promise.all([user.inCabinet(cancel), user.inCabinet(cancel)]);
  assert.equal(reversals[0][0].id, reversals[1][0].id);
  await user.inCabinet(async (sql) => {
    const [r] = await sql`select count(*)::int as n,sum(amount_sum)::text as total from glow.expenses`;
    assert.deepEqual([r.n, r.total], [6, "180000"]);
    const [totals] = await sql`select * from glow.finance_totals('2025-11-01','2025-11-30',null)`;
    assert.equal(Number(totals.after_costs) - Number(r.total), 320000);
    await sql`insert into glow.profit_goals(month,target_sum) values('2025-11-01',1200000)`;
  });
  for (const op of ["update", "delete"])
    await assert.rejects(
      user.inCabinet((sql) =>
        op === "update"
          ? sql`update glow.expenses set amount_sum=1 where id=${fixture.entry}`
          : sql`delete from glow.expenses where id=${fixture.entry}`
      ),
      { code: "42501" }
    );
  await withTestCabinet("profit-other", async (other) => {
    assert.equal((await other.inCabinet((sql) => sql`select * from glow.expenses`)).length, 0);
    await assert.rejects(other.inCabinet(cancel), { code: "P0001" });
  });
  console.log(
    "Расходы: короткий месяц, аренда за три дня, повторные запросы, обратные записи, прибыль и изоляция прошли."
  );

  const promiseKey = randomUUID(),
    receiptKey = randomUUID();
  const promise = (sql) =>
    sql`select glow.promise_transfer(${fixture.client},300000,glow.business_date()+7,${promiseKey})`;
  await Promise.all([user.inCabinet(promise), user.inCabinet(promise)]);
  await user.inCabinet(async (sql) => {
    const [p] = await sql`select remaining from glow.profit_open_dues where id=${promiseKey}`;
    assert.equal(Number(p.remaining), 300000);
    const [t] =
      await sql`select cash,debt from glow.finance_totals('-infinity',glow.business_date(),${fixture.client})`;
    assert.equal(Number(t.debt), 500000);
    await sql`select glow.record_payment(${fixture.client},glow.business_date(),100000,'transfer','receipt',gen_random_uuid())`;
  });
  const receive = (sql) => sql`select glow.collect_due(${promiseKey},${receiptKey},'transfer') as id`;
  const payments = await Promise.all([user.inCabinet(receive), user.inCabinet(receive)]);
  assert.equal(payments[0][0].id, payments[1][0].id);
  await user.inCabinet(async (sql) => {
    const [p] = await sql`select remaining from glow.profit_open_dues where id=${promiseKey}`;
    assert.equal(Number(p.remaining), 0);
    await sql`select glow.reverse_entry('payments',${payments[0][0].id},glow.business_date())`;
    const [r] =
      await sql`select remaining,resolved_on from glow.profit_open_dues d join glow.agreements a on a.id=d.agreement_id where d.id=${promiseKey}`;
    assert.equal(Number(r.remaining), 200000);
    assert.equal(r.resolved_on, null);
    const [cash] = await sql`select * from glow.cash_day('2025-11-19')`;
    assert.equal(Number(cash.incoming), 500000);
  });
  const undonePurchase = await user.inCabinet(async sql => {
    const [purchase] = await sql`select glow.buy_in_usd('Тестовая отменённая закупка','шт.','Отмена',
      glow.business_date()+180,glow.business_date(),1000,100,10000,gen_random_uuid()) as id`;
    await sql`select glow.reverse_entry('stock',${purchase.id},glow.business_date())`;
    return purchase.id;
  });
  assert.match(undonePurchase, /^[a-f0-9-]{36}$/);
  const model = [
    { weekday: 2, minutes: 480, exception: false, rent: 50000 },
    { weekday: 2, minutes: 0, exception: true, rent: 50000 },
  ];
  const scenario = { weekday: 2, mode: "hours", start: 600, end: 1080, pricePercent: 10 };
  const simulation = simulate(
    model,
    [
      { weekday: 2, start: 540, duration: 60 },
      { weekday: 2, start: 900, duration: 60 },
    ],
    100000,
    scenario
  );
  assert.deepEqual([simulation.affected, simulation.ceiling, simulation.retained], [1, 880000, 50]);
  assert.equal(simulate(model, [], 100000, { ...scenario, mode: "remove" }).rentChange, -50000);
  assert.equal(
    simulate([{ ...model[0], minutes: 0 }], [], 100000, { ...scenario, mode: "add" }).minuteChange,
    480
  );
  console.log(
    "Обещание не создало деньги; обычный перевод, двойной приём и отмена сошлись. Сценарии часов, дня, цены и аренды прошли."
  );

  const termKey = randomUUID(),
    usdKey = randomUUID(),
    bookingKey = randomUUID();
  const course = await user.inCabinet(async (sql) => {
    const [plan] =
      await sql`insert into glow.plans(client_id,name) values(${fixture.client},'Учебный курс') returning id`;
    await sql`insert into glow.plan_steps(client_id,plan_id,service_id,position,estimate_sum)
      select ${fixture.client},${plan.id},${fixture.service},i,1000000 from generate_series(1,2) i`;
    const [prepay] =
      await sql`select glow.record_payment(${fixture.client},glow.business_date(),500000,'card','receipt',gen_random_uuid(),null,'Предоплата курса') as id`;
    await sql`insert into glow.service_courses(client_id,plan_id,service_id,payment_id) values(${fixture.client},${plan.id},${fixture.service},${prepay.id})`;
    const [fx] = await sql`insert into glow.products(name,unit) values('Валютный препарат','шт.') returning id`;
    const [lot] =
      await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum) values(${fx.id},'До','2030-12-31',30000) returning id`;
    await sql`select glow.move_stock(${lot.id},glow.business_date()-3,1)`;
    await sql`insert into glow.service_passports(service_id,product_id,norm_milli) values(${fixture.service},${fx.id},1000)`;
    const [legacy] =
      await sql`insert into glow.plans(client_id,name) values(${fixture.client},'Курс для рассрочки') returning id`;
    await sql`insert into glow.plan_steps(client_id,plan_id,service_id,position,estimate_sum)
      select ${fixture.client},${legacy.id},${fixture.service},i,100000 from generate_series(1,2) i`;
    return plan.id;
  });
  const planParts = (sql) => sql`select glow.plan_installments(${course},glow.business_date(),7,14,${termKey})`;
  await Promise.all([user.inCabinet(planParts), user.inCabinet(planParts)]);
  await user.inCabinet(async (sql) => {
    const rows =
      await sql`select id,due_sum,(due_on-glow.business_date()) as offset_days from glow.payment_dues where plan_id=${course} order by position`;
    assert.deepEqual(
      rows.map((x) => Number(x.due_sum)),
      [214285, 214285, 214285, 214285, 214285, 214285, 214290]
    );
    assert.equal(rows[6].offset_days, 84);
    const [paid] = await sql`select glow.collect_due(${rows[0].id},gen_random_uuid(),'transfer') as id`;
    const [term] = await sql`select remaining from glow.profit_open_dues where id=${rows[0].id}`;
    assert.equal(Number(term.remaining), 0);
    await sql`select glow.reverse_entry('payments',${paid.id},glow.business_date())`;
    // Старый клиентский аванс участника курса остаётся в общем учётном ряду.
    const [debt] =
      await sql`insert into glow.charges(client_id,amount_sum,recorded_on) values(${fixture.client},800000,glow.business_date()) returning id`;
    assert.ok(debt.id);
  });
  const book = (sql) =>
    sql`select glow.take_booking_deposit(${fixture.booked},50000,'card',${bookingKey}) as id`;
  const copies = await Promise.all([user.inCabinet(book), user.inCabinet(book)]);
  assert.equal(copies[0][0].id, copies[1][0].id);
  await assert.rejects(
    user.inCabinet(
      (sql) => sql`select glow.take_booking_deposit(${fixture.booked},70000,'cash',gen_random_uuid())`
    ),
    { code: "P0001" }
  );
  await user.inCabinet(
    (sql) => sql`select glow.reverse_entry('payments',${copies[0][0].id},glow.business_date())`
  );
  const buy = (sql) =>
    sql`select glow.buy_in_usd('Валютный препарат','шт.','Валюта','2030-12-31',glow.business_date()-1,3000,1000,12500.5,${usdKey}) as id`;
  const invoices = await Promise.all([user.inCabinet(buy), user.inCabinet(buy)]);
  assert.equal(invoices[0][0].id, invoices[1][0].id);
  await user.inCabinet(async (sql) => {
    const [u] = await sql`select batch_id,total_sum from glow.usd_purchases where id=${usdKey}`;
    assert.equal(Number(u.total_sum), 125005);
    const [r] = await sql`select value_sum,quantity_milli from glow.stock2_balances where id=${u.batch_id}`;
    assert.deepEqual([Number(r.value_sum), Number(r.quantity_milli)], [125005, 3000]);
    const [use] =
      await sql`select glow.stock2_consume(${u.batch_id},glow.business_date(),3000,${fixture.client},${fixture.visit}) as id`;
    assert.equal(
      Number(
        (await sql`select amount_delta_sum from glow.stock_movements where id=${use.id}`)[0].amount_delta_sum
      ),
      -125005
    );
    await sql`select glow.reverse_entry('stock',${use.id},glow.business_date())`;
  });
  await withTestCabinet("profit-boundaries", async (other) => {
    await assert.rejects(other.inCabinet(book), { code: "P0001" });
    await assert.rejects(other.inCabinet(planParts), { code: "P0001" });
    assert.equal((await other.inCabinet((sql) => sql`select * from glow.usd_purchases`)).length, 0);
  });
  console.log(
    "Рассрочка: учтён аванс, семь взносов дают точный остаток; бронь и валютный приход устойчивы к повтору. Приход и списание — 125 005 сум."
  );

  const browser = await browserForTest();
  try {
    const context = await browser.newContext({
      baseURL: base.href,
      viewport: { width: 375, height: 812 },
      reducedMotion: "reduce",
    });
    context.setDefaultNavigationTimeout(90000);
    context.setDefaultTimeout(60000);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.request().resourceType() === "document" && r.status() >= 400)
        errors.push(`HTTP ${r.status()} ${new URL(r.url()).pathname}`);
    });
    // Проверяем реальные документы через прямые адреса. Даём WebKit закончить
    // подгрузку соседних ссылок до принудительной смены документа в тесте.
    const navigate = async (path) => {
      if (process.env.TEST_BROWSER === "webkit") await page.waitForLoadState("networkidle");
      const finances = path.startsWith("/cabinet/finances");
      await page.goto(finances ? path.split("#")[0] + "#finance-planning" : path);
      if (finances) {
        // Inactive tabs mount on first use. Wait for the requested report, not a hidden ledger.
        await page.locator("#tab-operations").waitFor({state:"attached"});
        if (await page.locator("#tab-planning").count()) await page.locator("#finance-planning").waitFor();
      }
    };
    await authenticate(page, user, false);
    await navigate("/cabinet/finances");
    await page.locator("#tab-operations").click();
    await page.locator("#operations").waitFor({state:"visible"});
    await page.getByRole("link", { name:"Внести расход" }).click();
    await page.getByLabel("Категория", {exact:true}).waitFor();
    await page.reload();
    await page.getByLabel("Категория", {exact:true}).waitFor();
    await navigate("/cabinet/settings#expenses");
    if (qa || (await page.locator("#panel-settings-expenses").count())) {
      await page.locator("#expenses").waitFor();
      await user.inCabinet(async (sql) => {
        const [missed] =
          await sql`select count(*)::int as n from glow.expenses where recorded_on='2025-10-31' and category='Связь'`;
        assert.equal(missed.n, 1, "Расход за прошлый месяц появился при первом открытии журнала");
      });
      if (!(await page.getByLabel("Категория", { exact: true }).isVisible()))
        await page.locator("#expenses summary").filter({ hasText: "Добавить расход" }).click();
      await page.getByLabel("Категория", { exact: true }).fill("Учебная связь");
      await page.getByLabel("Сумма расхода").fill("10000");
      await page.getByRole("button", { name: "Сохранить расход", exact: true }).click();
      await page.getByText("Учебная связь", { exact: true }).first().waitFor({ state: "attached" });
    }
    await navigate(monthUrl);
    if (qa || (await page.locator("#profit").count())) {
      const profit = page.locator("#profit");
      assert.match(await profit.innerText(), /320\s*(000|тыс)/);
      assert.match(await profit.innerText(), /60\s*000/);
      await profit.getByText("Доход в час по услугам", { exact: true }).click();
      assert.match(await profit.innerText(), /500\s*000/);
      if (qa || (await page.locator("#income-goal").count()))
        assert.match(await page.locator("#income-goal").innerText(), /200\s*000/);
      for (const width of [375, 1440])
        for (const theme of ["light", "dark"]) {
          await page.setViewportSize({ width, height: 900 });
          await page.evaluate((t) => localStorage.setItem("glow-theme", t), theme);
          for (const [path, selectors] of [
            [monthUrl, ["#profit", "#income-goal", "#profit-forecast", "#cash-check"]],
            ["/cabinet/clients/" + fixture.client, ["#promises", "#installments"]],
            ["/cabinet/settings#expenses", ["#expenses"]],
            ["/cabinet/stock", ["#usd-purchases", "#margin-alerts"]],
            ["/cabinet/appointments/" + fixture.booked, ["#booking-deposit"]],
          ]) {
            await navigate(path);
            for (const selector of selectors) {
              const block = page.locator(selector);
              if (!qa && !(await block.count())) continue;
              if (!(await block.isVisible())) {
                await navigate(path.split("#")[0] + selector);
              }
              await block.waitFor({state:"visible"}).catch(err => { throw new Error("Не виден " + path + selector, {cause:err}); });
              await block.scrollIntoViewIfNeeded();
              assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
              if (process.env.TEST_SCREENSHOT_DIR) {
                await mkdir(process.env.TEST_SCREENSHOT_DIR, { recursive: true });
                const stem = selector.slice(1) + "-" + width + "-" + theme;
                await block.screenshot({ path: join(process.env.TEST_SCREENSHOT_DIR, stem + ".png") });
                const form = block
                  .locator("details")
                  .filter({ has: page.locator("form") })
                  .first();
                if (await form.count()) {
                  await form.locator(":scope > summary").click();
                  assert.ok(
                    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
                    stem + " — раскрытая форма"
                  );
                  await form.screenshot({ path: join(process.env.TEST_SCREENSHOT_DIR, stem + "-form.png") });
                }
              }
            }
          }
        }
    }
    await navigate(monthUrl);
    if (qa || (await page.locator("#profit-forecast").count())) {
      const forecast = page.locator("#profit-forecast");
      await navigate("/cabinet/finances?p=this-month");
      assert.match(await forecast.innerText(), /В незакрытых записях по прайсу и планам — 1\s*000\s*000/);
      if (process.env.TEST_PROFIT_RETENTION === "1")
        assert.match(await forecast.innerText(), /верхняя оценка выручки — 2,8 млн сум/);
      await navigate(monthUrl);
      await forecast.getByText("Что если изменить график или цены").click();
      await forecast.getByLabel("Поднять цены на 10 %").check();
      assert.match(await forecast.innerText(), /При полной загрузке/);
    }
    if (qa || (await page.locator("#cash-check").count())) {
      const cash = page.locator("#cash-check");
      await cash.getByText("Сверить кассу", { exact: true }).click();
      await cash.getByLabel("Наличные на начало дня").fill("500000");
      await cash.getByLabel("Наличные при пересчёте").fill("500000");
      await cash.getByRole("button", { name: "Сохранить сверку" }).click();
      await cash.getByText("При пересчёте всё сошлось").waitFor();
    }
    await navigate("/cabinet/clients/" + fixture.client + "#promises");
    if (qa || (await page.locator("#promises").count())) {
      const panel = page.locator("#promises");
      await panel.getByText("Обещала перевести", { exact: true }).click();
      await panel.getByLabel("Обещанная сумма").fill("100000");
      await panel.getByRole("button", { name: "Запомнить срок" }).click();
      await panel
        .locator("li")
        .filter({ hasText: /100\s*000/ })
        .waitFor();
    }
    if (qa || (await page.locator("#installments").count())) {
      const section = page.locator("#installments");
      const create = section
        .locator("details")
        .filter({ has: page.locator("summary").filter({ hasText: "Курс для рассрочки" }) });
      await create.locator("summary").click();
      await create.getByLabel("Сколько взносов").fill("2");
      await create.getByLabel("Дней между взносами").fill("14");
      await create.getByRole("button", { name: "Создать график взносов" }).click();
      await section.getByRole("heading", { name: "Курс для рассрочки", exact: true }).waitFor();
    }
    await navigate("/cabinet/appointments/" + fixture.booked);
    if (qa || (await page.locator("#booking-deposit").count())) {
      const deposit = page.locator("#booking-deposit");
      await deposit.getByText("Внести предоплату за бронь").click();
      await deposit.getByLabel("Получено за бронь").fill("50000");
      await deposit.getByRole("button", { name: "Записать предоплату" }).click();
      await deposit.getByText(/Платёж учтён на общем балансе/).waitFor();
    }
    await navigate("/cabinet/stock");
    const purchaseEnabled = user.id;
    query(`insert into admin.flags(cabinet_id,feature,enabled) values('${purchaseEnabled}','usdPurchases',true)
      on conflict (cabinet_id,feature) do update set enabled=true`);
    await navigate("/cabinet/stock");
    const history = page.locator("#usd-purchases");
    await history.getByText(/История закупок/).click();
    const cancelled = history.getByRole("listitem").filter({ hasText: "Тестовая отменённая закупка" });
    await cancelled.getByText(/приход отменён/).waitFor();
    assert.equal(await cancelled.locator("s").count(), 1);
    if (!qa) {
      query(`delete from admin.flags where cabinet_id='${purchaseEnabled}' and feature='usdPurchases'`);
      await navigate("/cabinet/stock");
    }
    if (qa || (await page.locator("#usd-purchases").count())) {
      const purchase = page.locator("#usd-purchases");
      if (qa || (await page.locator("#margin-alerts").count()))
        assert.match(await page.locator("#margin-alerts").innerText(), /958\s*332/);
      await purchase.getByText("Внести валютную закупку").click();
      for (const [label, value] of [
        ["Название препарата", "Тестовый раствор"],
        ["Единица измерения", "мл"],
        ["Серия партии", "Браузер"],
        ["Количество в партии", "0,5"],
        ["Сумма всего счёта, USD", "1,25"],
        ["Курс за 1 USD, сум", "12000"],
      ]) {
        await purchase.getByLabel(label, { exact: true }).fill(value);
      }
      const expiry = purchase.getByLabel("Годна до", { exact: true });
      if ((await expiry.getAttribute("type")) === "text") {
        await expiry.fill("31.12.2030");
        await expiry.press("Tab");
      } else await expiry.fill("2030-12-31");
      await purchase.getByRole("button", { name: "Оприходовать партию" }).click();
      await purchase.getByText(/Тестовый раствор · Браузер/).waitFor({ state: "attached" });
    }
    if (qa) {
      await navigate("/cabinet/settings#version");
      await Promise.all([
        page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === "/cabinet/settings" &&
            response.request().method() === "POST" &&
            response.ok()
        ),
        page.getByRole("radio", { name: /^Базовая/ }).click(),
      ]);
      await page.locator('form[aria-busy="false"] button[value="basic"][aria-checked="true"]').waitFor();
      const [basicTier] = await user.inCabinet(
        (sql) => sql`select value from glow.cabinet_prefs where key='cabinet-tier'`
      );
      assert.equal(basicTier?.value, "basic");
      await navigate(monthUrl);
      await page.getByRole("region", { name: "Прибыль — в Pro" }).waitFor();
      await page.getByRole("region", { name: "Цель месяца — в Pro" }).waitFor();
      assert.equal(await page.locator("#profit,#profit-forecast,#cash-check").count(), 0);
      await navigate("/cabinet/settings#version");
      await Promise.all([
        page.waitForResponse(
          (response) =>
            new URL(response.url()).pathname === "/cabinet/settings" &&
            response.request().method() === "POST" &&
            response.ok()
        ),
        page.getByRole("radio", { name: /^Pro/ }).click(),
      ]);
      await page.locator('form[aria-busy="false"] button[value="pro"][aria-checked="true"]').waitFor();
      const [proTier] = await user.inCabinet(
        (sql) => sql`select value from glow.cabinet_prefs where key='cabinet-tier'`
      );
      assert.equal(proTier?.value, "pro");
    }
    const checkDay = "2025-11-25";
    const lossId = await user.inCabinet(async sql => {
      await sql`select glow.record_payment(${fixture.client},${checkDay},350050,'cash','receipt',gen_random_uuid())`;
      const [refund] = await sql`select glow.record_payment(${fixture.client},${checkDay},200000,'cash','refund',gen_random_uuid()) as id`;
      await sql`select glow.reverse_entry('payments',${refund.id},${checkDay})`;
      const [loss] = await sql`select glow.stock2_post(${fixture.batch},${checkDay},-200,'loss',null,null,null,gen_random_uuid(),'Учебные потери') as id`;
      return loss.id;
    });
    const selected = "/cabinet/finances?p=custom&from=" + checkDay + "&to=" + checkDay;
    await navigate(selected);
    const loss = page.getByTestId("stock-losses");
    assert.match(await loss.innerText(), /100\s000 сум/);
    assert.match(await page.locator("#profit .profit-parts > div").filter({hasText:"Потери препаратов"}).innerText(), /[−-]100\s000 сум/);
    await checkCashText(page.locator("#cash-check"));
    await page.goto("/cabinet?day=" + checkDay + "#day-cash");
    await checkCashText(page.locator("#day-cash"));
    async function checkCashText(panel) {
      await panel.getByText(/Наличными получено 350\s050 сум, выдано 0 сум, на расходы ушло 0 сум/).waitFor();
      await panel.getByText(/Движение за день с учётом отмен · 350\s050 сум/).waitFor();
    }
    await navigate(selected + "&client=" + fixture.client);
    assert.equal(await loss.count(), 0, "потери всего кабинета не отнесены к клиентке");
    await user.inCabinet(sql => sql`select glow.reverse_entry('stock',${lossId},${checkDay})`);
    await navigate(selected);
    assert.equal(await loss.count(), 0, "отменённые в тот же день потери дают ноль");
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
  if (process.env.TEST_PROFIT_LAYOUT === "1")
    execFileSync(process.execPath, ["tests/n2-layout.mjs"], {
      stdio: "inherit",
      env: {
        ...process.env,
        DEMO_CABINET_EMAIL: user.email,
        DEMO_CABINET_PASSWORD: user.password,
        N2_LAYOUT_PATHS: [
          "/cabinet/settings#expenses",
          monthUrl + "#profit",
          "/cabinet/clients/" + fixture.client,
          "/cabinet/stock",
          "/cabinet/appointments/" + fixture.booked,
        ].join(","),
        N2_LAYOUT_SCOPE:
          "#expenses,#profit,#income-goal,#cash-check,#profit-forecast,#promises,#usd-purchases,#installments,#margin-alerts,#booking-deposit",
      },
    });
});
