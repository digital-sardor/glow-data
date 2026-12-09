import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";

const migration = readFileSync(new URL("../../infra/n2-profit.sql", import.meta.url), "utf8");

await isolatedPanel(async ({ app, fixture: maintain }) => {
  const [{ id: cabinet }] = await app`insert into glow.cabinets default values returning id`;
  const inCabinet = work => app.begin(async sql => {
    await sql`select set_config('glow.cabinet_id', ${cabinet}, true)`;
    return work(sql);
  });
  const fixture = await inCabinet(async sql => {
    const [client] = await sql`insert into glow.clients(name) values ('Учебное обещание') returning id`;
    const [service] = await sql`insert into glow.services(name) values ('Учебный приём') returning id`;
    const [appointment] = await sql`insert into glow.appointments(client_id,scheduled_on,scheduled_at)
      values(${client.id},glow.business_date(),'10:00') returning id`;
    const [visit] = await sql`select visit_id from glow.close_appointment(${appointment.id},gen_random_uuid(),glow.business_date(),
      ${service.id},500000,0,null,0,200000,'transfer',0,'')`;
    const due = randomUUID();
    await sql`select glow.promise_transfer(${client.id},300000,glow.business_date(),${due})`;
    return { client: client.id, visit: visit.visit_id, due };
  });
  // Simulate a link left by the old visit-payment allocator, followed by manual closure.
  await inCabinet(async sql => {
    await sql`insert into glow.due_receipts(client_id,due_id,payment_id,amount_sum)
      select client_id,${fixture.due},id,amount_sum from glow.payments where visit_id=${fixture.visit}`;
    await sql`update glow.agreements set resolved_on=glow.business_date()
      where id=(select agreement_id from glow.payment_dues where id=${fixture.due})`;
  });
  const state = () => inCabinet(async sql => {
    const [row] = await sql`select d.remaining,a.resolved_on is not null as closed from glow.profit_open_dues d
      join glow.agreements a on a.id=d.agreement_id where d.id=${fixture.due}`;
    return [Number(row.remaining), row.closed];
  });
  const before = await state();
  assert.deepEqual(before, [300000, true]);
  const migrated = [];
  for (let run = 0; run < 2; run++) {
    maintain(migration);
    migrated.push(await state());
  }

  const { due, client, visit } = fixture;
  const [refundId] = await inCabinet(async sql => {
    await sql`select glow.collect_due(${due},gen_random_uuid(),'transfer')`;
    return sql`select glow.record_payment(${client},glow.business_date(),120000,'transfer','refund',gen_random_uuid(),${visit}) id`;
  });
  const refunded = await state();
  await inCabinet(sql => sql`select glow.reverse_entry('payments',${refundId.id},glow.business_date())`);
  assert.deepEqual({ migrated, refunded, reversed: await state() }, {
    migrated: [[300000, true], [300000, true]],
    refunded: [120000, false],
    reversed: [0, true],
  });
});
console.log("Два прохода миграции сохраняют ручное закрытие. Возврат, привязанный к приёму, возвращает остаток.");
