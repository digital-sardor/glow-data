import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rollbackFixture } from "./n3-admin-operations.mjs";

await rollbackFixture(async({sql,change,cab})=>{
  const report=async name=>(await sql`select admin.report(${name}) as value`)[0].value;
  const before=(await report("overview")).metrics;
  await change("tariff",{tier:"pro",price_sum:360000,period_months:3,trial_days:14});
  // Another subscription may use this tariff. Compare immediately before and after our subscription.
  const base=(await report("overview")).metrics;
  await change("subscription",{cabinet_id:cab,tier:"pro",status:"active",paid_until:"2099-01-01"});
  let metrics=(await report("overview")).metrics;
  assert.equal(metrics.mrr_sum-base.mrr_sum,120000);
  assert.equal(metrics.income_sum,before.income_sum);
  const request=randomUUID();
  await change("payment",{id:request,cabinet_id:cab,amount_sum:360000,method:"transfer"});
  metrics=(await report("overview")).metrics;
  assert.equal(metrics.income_sum-base.income_sum,360000);
  let monthly=(await report("payments")).monthly.at(-1);
  assert.equal(monthly.income_sum,metrics.income_sum);
  await change("reverse_payment",{id:randomUUID(),reversal_of:request});
  assert.equal((await report("payments")).monthly.at(-1).income_sum,base.income_sum);
  await change("subscription",{cabinet_id:cab,tier:"pro",status:"active",paid_until:"2000-01-01"});
  metrics=(await report("overview")).metrics;
  assert.equal(metrics.mrr_sum,base.mrr_sum);
  assert.equal(metrics.overdue_period_sum-base.overdue_period_sum,360000);
  const cabinet=async()=>(await sql`select admin.report('cabinet',${cab}) as value`)[0].value;
  assert.equal((await cabinet()).tier,"pro");
  await change("settings",{downgrade_expired:true});
  assert.equal((await cabinet()).tier,"basic");
  console.log("Оплата за квартал, месячный доход, нормализация MRR, долг, сторно и правило истечения проверены.");
});
