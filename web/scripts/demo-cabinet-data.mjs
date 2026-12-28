import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { aggregate } from "../../docs/demo-data/aggregate.mjs";
import { query } from "./local-db.mjs";

export const root = new URL("../../", import.meta.url);
export const data = JSON.parse(await readFile(new URL("docs/demo-data/demo-cabinet.json", root), "utf8"));
const archivedSummary = JSON.parse(await readFile(new URL("docs/demo-data/demo-summary.json", root), "utf8"));

const addDays = (day, amount) => new Date(Date.parse(day) + amount * 86400000).toISOString().slice(0, 10);

export function demoSnapshot(asOf) {
  if (!asOf) return { data, summary: archivedSummary };
  assert.match(asOf, /^\d{4}-\d{2}-\d{2}$/);
  const offset = (Date.parse(asOf) - Date.parse(data.meta.today)) / 86400000;
  // Shift dates, not amounts, so the fixed brandbook and the control example keep their original values.
  const dated = JSON.parse(JSON.stringify(data), (key, value) =>
    typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? addDays(value, offset) : value);
  const first = new Date(asOf.slice(0, 7) + "-01");
  first.setUTCMonth(first.getUTCMonth() - 11);
  dated.meta.period = { from: first.toISOString().slice(0, 10), to: asOf };
  dated.night2.goal.month = asOf.slice(0, 7);

  // Monthly rent follows a calendar day, not the number of days elapsed
  // since the original fixture. A shifted row on the wrong day would be
  // posted a second time on the first visit to Finances.
  const { rentRule, expenses } = dated.night2;
  const rentDay = Math.min(28, Number(rentRule.starts.slice(8)));
  const lastRent = new Date(asOf.slice(0, 7) + "-01T00:00:00Z");
  if (Number(asOf.slice(8)) < rentDay) lastRent.setUTCMonth(lastRent.getUTCMonth() - 1);
  const rent = expenses.filter(row => row.fixed && row.category === rentRule.category);
  rent.forEach((row, index) => {
    const due = new Date(lastRent);
    due.setUTCMonth(due.getUTCMonth() - rent.length + 1 + index, rentDay);
    row.date = due.toISOString().slice(0, 10);
  });
  rentRule.starts = rent[0].date;

  // Keep any existing future bookings, fill uncovered days, and leave today's bookings open.
  const sample = data.appointments[0];
  for (let offset = 0; offset < 14; offset++) {
    const date = addDays(asOf, offset);
    if (!dated.appointments.some(item => item.date === date)) {
      dated.appointments.push({ ...sample, id: "rolling-" + offset, date, time: "17:00",
        clientId: dated.clients[(offset + 5) % dated.clients.length].id });
    }
    if (!dated.night2.exceptions.some(item => item.date === date)) {
      dated.night2.exceptions.push({ date, kind: "hours", start: "10:00", end: "19:30" });
    }
  }
  return { data: dated, summary: aggregate(dated) };
}

export const q = value => value == null ? "null" : "'" + String(value).replace(/'/g, "''") + "'";

export function demoEmail() {
  const email = (process.env.DEMO_CABINET_EMAIL || "demo@example.test").toLowerCase();
  assert.ok(/^[a-z\d._+-]+@example\.test$/.test(email), "Демо-кабинет живёт только на вымышленной почте в example.test.");
  return email;
}

export function requireDemoSchema() {
  const missing = query(`select string_agg(name, ', ' order by name)
    from unnest(array['service_passports', 'schedule_week', 'schedule_exceptions', 'stock2_movements',
      'stock2_balances', 'expenses', 'expense_rules', 'profit_goals', 'retention_touches', 'retention_outcomes']) as name
    where to_regclass('glow.' || name) is null;`);
  assert.equal(missing, "", "Не хватает локальных миграций (" + missing + "). Запустите npm run migrate:local.");
}

// Only add dates independently derived from the fixture's monthly rule.
// Reading the posting cutoff rather than today's date also covers a cabinet
// which has not been opened since the previous month. Never skip actual rows.
export function expectedExpenses(sample,through) {
  const {expenses,rentRule:r}=sample.night2;
  const rows=expenses.map(e=>[e.date,e.category,e.amount,e.fixed,e.fixed,false]);
  if (!through) return rows;
  assert.equal(r.cadence,"monthly");
  assert.match(through,/^\d{4}-\d{2}-\d{2}$/);
  const last=expenses.filter(e=>e.fixed && e.category===r.category).map(e=>e.date).sort().at(-1);
  assert.ok(last);
  const day=Number(r.starts.slice(8));
  const month=new Date(last.slice(0,7)+"-01T00:00:00Z");
  while(true){
    month.setUTCMonth(month.getUTCMonth()+1);
    const due=new Date(month);
    due.setUTCMonth(due.getUTCMonth()+1,0);
    due.setUTCDate(Math.min(day,due.getUTCDate()));
    const date=due.toISOString().slice(0,10);
    if(date>through)return rows;
    rows.push([date,r.category,r.amount,r.fixed,true,false]);
  }
}

export function checkDemoCabinet(email) {
  requireDemoSchema();
  const cabinetId = query(`select cabinet_id from glow.accounts where email = ${q(email)};`);
  assert.match(cabinetId, /^[0-9a-f-]{36}$/, "Демо-кабинета нет. Запустите npm run demo:cabinet.");
  const selected = process.env.DEMO_TARGET === "cloud" ? "" : query(`select coalesce(demo_as_of::text,'') from glow.cabinets where id = ${q(cabinetId)};`);
  const { data, summary } = demoSnapshot(selected);
  const fromTo = [summary.year, ...summary.months].map((row, i) => `(${i}, ${q(row.from)}::date, ${q(row.to)}::date)`).join(", ");
  const expectedMoney = [summary.year, ...summary.months].map(row => [
    row.cashIn, row.refunds, row.cash, row.revenue, row.cogs, row.margin, row.advancesEnd, row.debtsEnd,
  ]);
  const { servicePassports, workingWeek, exceptions, rentRule, goal, contacts } = data.night2;
  const serviceName = id => data.services.find(service => service.id === id)?.name ?? null;
  const productName = id => data.preparations.find(product => product.id === id)?.name ?? null;
  const { series, label } = data.batches.find(batch => batch.id === "b-0047");
  const sampleSeries = `${label} · ${series}`;
  const checks = [
    ["Деньги за год и месяцы", expectedMoney, `select jsonb_build_array(receipts, refunds, cash, revenue, costs, after_costs, advance, debt)
      from (values ${fromTo}) p(i, start_on, end_on) cross join lateral glow.finance_totals(p.start_on, p.end_on, null) order by p.i`],
    ["Паспорта", servicePassports.map(p => [serviceName(p.serviceId), productName(p.productId), p.norm ?? null,
      p.repeat?.[0] ?? null, p.repeat?.[1] ?? null, p.course?.[0] ?? null, p.course?.[1] ?? null,
      p.buffer, p.control ?? null, p.before ?? "", p.after, p.coursePrice]),
    `select jsonb_build_array(s.name, product.name, norm_milli, repeat_from_days, repeat_to_days, course_count, interval_days,
      buffer_minutes, control_days, before_note, after_note, course_price_sum)
      from glow.service_passports p join glow.services s on s.id = p.service_id
      left join glow.products product on product.id = p.product_id`],
    ["Рабочая неделя", workingWeek.map(w => [w.weekday, w.start, w.end]),
      `select jsonb_build_array(weekday, to_char(starts_at,'HH24:MI'), to_char(ends_at,'HH24:MI')) from glow.schedule_week`],
    ["Исключения графика", exceptions.map(e => [e.date, e.date, e.kind, e.start, e.end]),
      `select jsonb_build_array(starts_on, ends_on, kind, to_char(starts_at,'HH24:MI'), to_char(ends_at,'HH24:MI'))
      from glow.schedule_exceptions`],
    ["Длительность будущих записей", data.appointments.map(a => [a.date, a.time, data.services.find(s => s.id === a.serviceId).minutes]),
      `select jsonb_build_array(scheduled_on, to_char(scheduled_at,'HH24:MI'), duration_minutes) from glow.appointments
      where not exists(select from glow.visits v where v.appointment_id=glow.appointments.id)`],
    ["Дробный расход", data.stockMoves.filter(m => !Number.isInteger(m.qty)).map(m => [m.date, -Math.round(m.qty * 1000), -m.amount]),
      `select jsonb_build_array(recorded_on, quantity_milli, amount_delta_sum)
      from glow.stock2_movements m join glow.batches b on m.batch_id = b.id
      where b.series = ${q(sampleSeries)} and m.quantity_milli % 1000 <> 0`],
    ["Остатки и стоимость всех партий", summary.batches.map(b => [`${b.label} · ${b.series}`, Math.round(b.left * 1000), b.leftAmount]),
      "select jsonb_build_array(series, quantity_milli, value_sum) from glow.stock2_balances"],
    ["Расходы и наступившие повторы", expectedExpenses,
      // Only exact same-day cancellations have no effect on the daily ledger.
      // A later refund or an unmatched entry must still fail the fixture check.
      `with neutral as (
         select e.id, r.id as undo from glow.expenses e join glow.expenses r
           on r.cabinet_id=e.cabinet_id and r.reversal_of=e.id
          and e.reversal_of is null and r.rule_id is null
          and r.recorded_on=e.recorded_on and r.category=e.category
          and r.amount_sum=-e.amount_sum and r.fixed=e.fixed and r.cash_paid=e.cash_paid
       ) select jsonb_build_array(recorded_on,category,amount_sum,fixed,rule_id is not null,cash_paid)
         from glow.expenses x where not exists(select from neutral n where x.id in (n.id,n.undo))`],
    ["Правило аренды", [[rentRule.category, rentRule.amount, rentRule.fixed, rentRule.cadence, rentRule.starts,null,false]],
      "select jsonb_build_array(category, amount_sum, fixed, cadence, starts_on, stopped_on, cash_paid) from glow.expense_rules"],
    ["Цель месяца", [[goal.month + "-01", goal.amount]], "select jsonb_build_array(month, target_sum) from glow.profit_goals"],
    ["Касания и результаты", contacts.map(c => [data.clients.find(client => client.id === c.clientId).name,
      c.date, c.reason, c.channel, c.outcome, c.appointmentDate ?? null, Boolean(c.appointmentId),
      c.outcome === "visited" ? data.visits.find(v => v.id === c.appointmentId).amount : 0]),
      `select jsonb_build_array(c.name, (t.sent_at at time zone 'Asia/Tashkent')::date, t.template_key, t.channel,
        case when r.visit_id is not null then 'visited' when r.appointment_id is not null then 'booked' else 'contacted' end,
        a.scheduled_on, r.answered, r.revenue)
      from glow.retention_touch_results(${q(data.meta.today)}) r join glow.retention_touches t on t.id = r.touch_id
      join glow.clients c on c.id = r.client_id
      left join glow.appointments a on a.id = r.appointment_id`],
  ];
  const selects = checks.map(([, , select], i) =>
    `select ${i} as n, coalesce(jsonb_agg(item), '[]'::jsonb) as rows from (${select}) actual(item)`);
  // Same snapshot and tenant as the ledger being compared.
  selects.push(`select ${checks.length} as n, jsonb_build_array(max(through_day),glow.business_date()) as rows from glow.expense_posting_months`);
  const actual = JSON.parse(query(`begin;
    select set_config('glow.cabinet_id', ${q(cabinetId)}, true) \\g /dev/null
    set local role glow_app;
    select jsonb_agg(rows order by n) from (${selects.join("\nunion all\n")}) checks;
    commit;`));

  const [through,today]=actual.pop();
  assert.ok(!through || through<=today,"Проведение расходов датировано будущим");
  const failed = [];
  let checked = 0;
  for (const [i, [name, reference]] of checks.entries()) {
    const expected=reference===expectedExpenses ? expectedExpenses(data,through) : reference;
    const sortRows = rows => rows.map(row => JSON.stringify(row)).sort();
    // Отдельная сверка каждого значения финансов, для прочих данных — всей строки.
    const want = i === 0 ? expected.flat() : sortRows(expected);
    const got = i === 0 ? actual[i].flat() : sortRows(actual[i]);
    checked += want.length;
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      const different = want.findIndex((value, index) => value !== got[index]);
      failed.push(`${name}: ожидалось ${want.length} значений, в базе ${got.length}` +
        (different < 0 ? "" : `, первое расхождение: в базе ${got[different]}, у генератора ${want[different]}`));
    }
  }
  assert.equal(failed.length, 0, failed.join("\n"));
  console.log(`Сошлись все ${checked} проверок: ${checks.map(([name]) => name.toLowerCase()).join(", ")}.`);
}
