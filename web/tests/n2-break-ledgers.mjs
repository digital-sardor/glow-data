import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";

async function seed(sql) {
  const [{ day, before }] = await sql`select glow.business_date()::text as day, (glow.business_date()-1)::text as before`;
  const [client] = await sql`insert into glow.clients(name) values ('Учебная клиентка T') returning id`;
  const [service] = await sql`insert into glow.services(name,price_sum) values ('Учебная услуга T',1200000) returning id`;
  const [appointment] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
    values (${client.id},${service.id},${day},'10:00') returning id`;
  const [product] = await sql`insert into glow.products(name,unit) values ('Учебный препарат T','мл') returning id`;
  const [batch] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
    values (${product.id},'T',glow.business_date()+31,100) returning id`;
  await sql`select glow.stock2_receive_valued(${batch.id},${before},1000,101,${randomUUID()})`;
  return { day, before, client: client.id, service: service.id, appointment: appointment.id, batch: batch.id };
}

test("параллельное закрытие приёма, платёж и обратная запись", async () => {
  await withTestCabinet("break-visit", async ({ inCabinet }) => {
    const f = await inCabinet(seed);
    const counts = () => inCabinet(async sql => (await sql`select
      (select count(*)::int from glow.visits) as visits,
      (select count(*)::int from glow.charges) as charges,
      (select count(*)::int from glow.payments) as payments,
      (select count(*)::int from glow.stock_movements where visit_id is not null) as writes`)[0]);
    const finish = (key, qty) => inCabinet(sql => sql`select * from glow.close_appointment(
      ${f.appointment},${key},${f.day},${f.service},1200000,200000,${f.batch},${qty},200000,'cash',0,'')`);
    const key = randomUUID();
    await assert.rejects(finish(key, 2), /недостаточно/i);
    assert.deepEqual(await counts(), { visits: 0, charges: 0, payments: 0, writes: 0 });
    const [[a], [b]] = await Promise.all([finish(key, 1), finish(randomUUID(), 1)]);
    assert.equal(a.visit_id, b.visit_id);
    assert.notEqual(a.created, b.created);
    assert.deepEqual(await counts(), { visits: 1, charges: 1, payments: 1, writes: 1 });

    const paymentKey = randomUUID();
    const pay = (amount, id = paymentKey) => inCabinet(async sql => (await sql`select
      glow.record_payment(${f.client},${f.day},${amount},'cash','receipt',${id}) as id`)[0].id);
    await assert.rejects(pay(-1), /положительную сумму/);
    const [p, q] = await Promise.all([pay(300000), pay(300000)]);
    assert.equal(p, q);
    await assert.rejects(pay(300001), /платёж уже сохранён/);
    assert.equal((await counts()).payments, 2);

    const reverse = () => inCabinet(async sql => (await sql`select glow.reverse_entry('payments',${p},${f.day}) as id`)[0].id);
    const [x, y] = await Promise.all([reverse(), reverse()]);
    assert.equal(x, y);
    assert.notEqual(x, p);
    const ledger = await inCabinet(sql => sql`select reversal_of,kind,amount_sum::int as amount
      from glow.payments where id in (${p},${x}) order by reversal_of nulls first`);
    assert.deepEqual([...ledger], [
      { reversal_of: null, kind: "receipt", amount: 300000 },
      { reversal_of: p, kind: "refund", amount: 300000 },
    ]);
  });
});

test("возврат ограничен оставшимися оплатами этой клиентки, в том числе при одновременной отправке", async () => {
  await withTestCabinet("refund-cap", async ({ inCabinet }) => {
    const f = await inCabinet(seed);
    const post = (kind, amount, key = randomUUID(), day = f.day, method = "cash") =>
      inCabinet(async sql => (await sql`select glow.record_payment(${f.client},${day},${amount},${method},${kind},${key}) as id`)[0].id);
    const reverse = id => inCabinet(sql => sql`select glow.reverse_entry('payments',${id},${f.day})`);
    const cash = day => inCabinet(async sql => (await sql`select incoming::int, outgoing::int, expenses::int from glow.cash_day(${day})`)[0]);
    await assert.rejects(post("refund", 1), /Можно вернуть до 0 сум/);
    await post("receipt", 350050, randomUUID(), f.before, "card");
    const cancelledReceipt = await post("receipt", 250000, randomUUID(), f.before);
    await reverse(cancelledReceipt);
    await assert.rejects(post("refund", 350051), /Можно вернуть до 350 050 сум/);
    const races = await Promise.allSettled([post("refund", 250000), post("refund", 250000)]);
    const saved = races.filter(result => result.status === "fulfilled");
    assert.equal(saved.length, 1);
    assert.match(races.find(result => result.status === "rejected").reason.message, /Можно вернуть до 100 050 сум/);
    const key = randomUUID();
    const final = await post("refund", 100050, key);
    assert.equal(await post("refund", 100050, key), final);
    await assert.rejects(post("refund", 1), /Можно вернуть до 0 сум/);
    await reverse(saved[0].value);
    await post("refund", 250000);
    assert.deepEqual(await cash(f.before), { incoming: 250000, outgoing: 0, expenses: 0 });
    assert.deepEqual(await cash(f.day), { incoming: -250000, outgoing: 350050, expenses: 0 });
    await inCabinet(async sql => {
      const [other] = await sql`insert into glow.clients(name) values ('Другая учебная клиентка') returning id`;
      await sql`select glow.record_payment(${other.id},${f.day},999999999,'cash','receipt',gen_random_uuid())`;
    });
    await assert.rejects(post("refund", 1), /Можно вернуть до 0 сум/);
  });
});

test("списание потерь до нуля, параллельные повторы и точное восстановление", async () => {
  await withTestCabinet("break-loss", async ({ inCabinet }) => {
    const f = await inCabinet(seed);
    const vial = randomUUID();
    await inCabinet(sql => sql`select glow.stock2_open(${f.batch},${f.day},2,1000,${vial})`);
    const balance = () => inCabinet(async sql => (await sql`select b.quantity_milli::int as quantity,
      b.value_sum::int as value, v.remaining::int as remaining
      from glow.stock2_balances b join glow.stock2_vial_balances v on v.batch_id=b.id where v.id=${vial}`)[0]);
    const lose = (qty, key = randomUUID()) => inCabinet(async sql => (await sql`select
      glow.stock2_loss(${vial},${qty},'Учебная потеря',${key}) as id`)[0].id);

    const races = await Promise.allSettled([lose(600), lose(600)]);
    const saved = races.filter(result => result.status === "fulfilled");
    assert.equal(saved.length, 1);
    assert.match(races.find(result => result.status === "rejected").reason.message, /недостаточно|остаток/i);
    assert.deepEqual(await balance(), { quantity: 400, value: 40, remaining: 400 });
    await assert.rejects(lose(401), /недостаточно|остаток/i);
    await assert.rejects(lose(-1), /укажите потери/i);
    await assert.rejects(lose(2_147_483_648), /количество/i);
    const key = randomUUID();
    const [a, b] = await Promise.all([lose(400, key), lose(400, key)]);
    assert.equal(a, b, "Повтор принят даже после исчерпания остатка");
    assert.deepEqual(await balance(), { quantity: 0, value: 0, remaining: 0 });
    await assert.rejects(lose(1), /недостаточно|остаток/i);

    const reverse = id => inCabinet(async sql => (await sql`select glow.reverse_entry('stock',${id},${f.day}) as id`)[0].id);
    const [x, y] = await Promise.all([reverse(a), reverse(a)]);
    assert.equal(x, y);
    await reverse(saved[0].value);
    assert.deepEqual(await balance(), { quantity: 1000, value: 101, remaining: 1000 });
    const [ledger] = await inCabinet(sql => sql`select count(*)::int as entries,
      count(reversal_of)::int as reversals, sum(amount_delta_sum)::int as amount from glow.stock2_movements where kind='loss'`);
    assert.deepEqual(ledger, { entries: 4, reversals: 2, amount: 0 });

    await withTestCabinet("break-loss-other", async other => {
      await assert.rejects(other.inCabinet(sql => sql`select glow.stock2_loss(${vial},1,'Учебная потеря',${randomUUID()})`), /не найден/);
      await assert.rejects(other.inCabinet(sql => sql`select glow.reverse_entry('stock',${a},${f.day})`), /не найдена/);
    });
  });
});

test("границы дня и месяца в деньгах, параллельная отмена расхода", async () => {
  await withTestCabinet("break-period", async ({ inCabinet }) => {
    const f = await inCabinet(seed);
    const expense = await inCabinet(async sql => {
      await sql`select glow.record_payment(${f.client},'2024-02-29',1000,'cash','receipt',${randomUUID()})`;
      await sql`select glow.record_payment(${f.client},'2024-03-01',2000,'cash','receipt',${randomUUID()})`;
      const [e] = await sql`insert into glow.expenses(recorded_on,category,amount_sum,cash_paid)
        values ('2024-02-29','Учебный расход',300,true) returning id`;
      return e.id;
    });
    const forDay = day => inCabinet(async sql => (await sql`select incoming::int,outgoing::int,expenses::int from glow.cash_day(${day})`)[0]);
    assert.deepEqual(await forDay("2024-02-29"), { incoming: 1000, outgoing: 0, expenses: 300 });
    assert.deepEqual(await forDay("2024-03-01"), { incoming: 2000, outgoing: 0, expenses: 0 });
    const undo = () => inCabinet(async sql => (await sql`select glow.reverse_expense(${expense},'2024-03-01') as id`)[0].id);
    const [a, b] = await Promise.all([undo(), undo()]);
    assert.equal(a, b);
    assert.deepEqual(await forDay("2024-02-29"), { incoming: 1000, outgoing: 0, expenses: 300 });
    assert.deepEqual(await forDay("2024-03-01"), { incoming: 2000, outgoing: 0, expenses: -300 });

    await inCabinet(async sql => {
      const [rule] = await sql`insert into glow.expense_rules(starts_on,category,amount_sum,fixed,cadence)
        values ('2024-01-31','Учебная ежемесячная аренда',600,true,'monthly') returning id`;
      for (const month of ["2024-02-01", "2024-03-01", "2025-02-01"]) {
        await sql`select glow.post_expenses(${month},'{}'::date[],glow.business_date())`;
      }
      const posted = await sql`select recorded_on::text as day, amount_sum::int as amount from glow.expenses
        where rule_id=${rule.id} order by recorded_on`;
      assert.deepEqual([...posted], [
        { day: "2024-02-29", amount: 600 }, { day: "2024-03-31", amount: 600 }, { day: "2025-02-28", amount: 600 },
      ]);
    });
  });
});

test("финансовое обещание остаётся долгом; завершённый приём не закрывает очередь повторов", async () => {
  await withTestCabinet("break-retention", async ({ inCabinet }) => {
    const f = await inCabinet(seed);
    const due = () => inCabinet(async sql => [...await sql`select kind,amount::int
      from glow.retention_due(${f.day},${f.client}) order by kind`]);
    const key = randomUUID();
    await inCabinet(sql => sql`select glow.close_appointment(${f.appointment},${key},${f.day},${f.service},
      1200000,200000,null,0,0,'cash',0,'')`);
    await inCabinet(async sql => {
      // Прошедшая запись не должна влиять на распознавание финансовой договорённости.
      await sql`update glow.appointments set scheduled_on=${f.before} where id=${f.appointment}`;
      await sql`select glow.promise_transfer(${f.client},200000,${f.day},${randomUUID()})`;
    });
    assert.deepEqual(await due(), [{ kind: "debt", amount: 1000000 }]);

    await inCabinet(async sql => {
      await sql`update glow.appointments set scheduled_on=${f.day} where id=${f.appointment}`;
      await sql`insert into glow.agreements(client_id,note,window_from,window_to)
        values (${f.client},'Вымышленный осмотр',${f.day},${f.day})`;
    });
    assert.deepEqual(await due(), [{ kind: "debt", amount: 1000000 }, { kind: "repeat", amount: 1200000 }]);

    await inCabinet(sql => sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values (${f.client},${f.service},glow.business_date()+1,'10:00')`);
    assert.deepEqual(await due(), [{ kind: "debt", amount: 1000000 }], "Действующая запись скрывает приглашение на повтор");
  });
});

test("повтор сверки закрытия дня подтверждает только те же введённые суммы", async () => {
  await withTestCabinet("break-cash", async ({ inCabinet }) => {
    const f = await inCabinet(seed);
    const key = randomUUID();
    const post = (counted, expected, day = f.day) => inCabinet(sql => sql`insert into glow.cash_checks
      (checked_on,opening_sum,expected_sum,counted_sum,request_key) values (${day},1000,${expected},${counted},${key})
      on conflict (cabinet_id,request_key) do nothing`);
    await Promise.all([post(1100, 1100), post(1100, 1100)]);
    // После сверки в кассе мог появиться ещё один платёж. Повтор формы не заменяет снимок сверки.
    await post(1100, 1300);
    await assert.rejects(post(1200, 1200), /сверка уже сохранена/i);
    await assert.rejects(post(1100, 1100, f.before), /сверка уже сохранена/i);
    await assert.rejects(inCabinet(sql => sql`insert into glow.cash_checks
      (checked_on,opening_sum,expected_sum,counted_sum,request_key) values (${f.day},-1,0,0,${randomUUID()})`), { code: "23514" });
    const rows = await inCabinet(sql => sql`select opening_sum::int as opening,expected_sum::int as expected,
      counted_sum::int as counted from glow.cash_checks`);
    assert.deepEqual([...rows], [{ opening: 1000, expected: 1100, counted: 1100 }]);
  });
});

test("чужие идентификаторы не дают менять деньги, склад, расписание или читать услуги", async () => {
  await withTestCabinet("break-actions", owner => withTestCabinet("break-actions-other", async other => {
    const f = await owner.inCabinet(async sql => {
      const base = await seed(sql);
      const [expense] = await sql`insert into glow.expenses(recorded_on,category,amount_sum)
        values (${base.day},'Учебный расход',1000) returning id`;
      return { ...base, expense: expense.id };
    });

    const denied = [
      sql => sql`select glow.reverse_expense(${f.expense},${f.day})`,
      sql => sql`select glow.take_booking_deposit(${f.appointment},100,'cash',${randomUUID()})`,
      sql => sql`select glow.stock2_count(${f.batch},1000,1,'Учебный пересчёт',${randomUUID()})`,
      sql => sql`select glow.stock2_open(${f.batch},${f.day},2,1000,${randomUUID()})`,
    ];
    for (const attempt of denied) await assert.rejects(other.inCabinet(attempt), { code: "P0001" });

    await other.inCabinet(async sql => {
      const moved = await sql`update glow.appointments set scheduled_at='11:00' where id=${f.appointment} returning id`;
      const [price] = await sql`select glow.service_price_on(${f.service},${f.day}) as value`;
      assert.equal(moved.length, 0);
      assert.equal(price.value, null);
      assert.equal((await sql`select from glow.retention_due(${f.day},${f.client})`).length, 0);
    });

    const [unchanged] = await owner.inCabinet(sql => sql`select
      (select count(*)::int from glow.expenses) as expenses,
      (select count(*)::int from glow.payments) as payments,
      (select count(*)::int from glow.stock2_vials) as vials,
      (select quantity_milli::int from glow.stock2_balances where id=${f.batch}) as quantity,
      (select to_char(scheduled_at,'HH24:MI') from glow.appointments where id=${f.appointment}) as time`);
    assert.deepEqual(unchanged, { expenses: 1, payments: 0, vials: 0, quantity: 1000, time: "10:00" });
  }));
});
