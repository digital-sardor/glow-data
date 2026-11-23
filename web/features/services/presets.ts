import type { TransactionSql } from "postgres";
import { can } from "../../lib/features";
import type { VisitPreset } from "./visit-context";

type Source = { service: string; price: string | null; product: string | null; milli: number | null };
async function availablePreset(sql: TransactionSql, row: Source): Promise<VisitPreset> {
  const preset: VisitPreset = { service: row.service, batch: "", quantity: "1" };
  if (row.price !== null) preset.price = row.price;
  if (row.product && row.milli && (row.milli % 1000 === 0 || await can("stock2", sql))) {
    const balances = await can("stock2", sql) ? sql`glow.stock2_balances` : sql`glow.batch_balances`;
    const [batch] = await sql`select id from ${balances} where product_id=${row.product}
      and expires_on >= glow.business_date() and quantity >= ${row.milli / 1000}
      order by expires_on, series, id limit 1`;
    if (batch) { preset.batch = batch.id; preset.quantity = String(row.milli / 1000); }
  }
  return preset;
}
export async function getAppointmentPreset(sql: TransactionSql, appointmentId: string): Promise<VisitPreset | undefined> {
  if (!await can("servicePassport", sql)) return;
  const [row] = await sql<Source[]>`select s.name as service, coalesce(ps.estimate_sum,s.price_sum)::text as price,
    p.product_id as product, p.norm_milli as milli from glow.appointments a
    left join glow.plan_steps ps on ps.id=a.plan_step_id join glow.services s on s.id=coalesce(a.service_id,ps.service_id)
    join glow.service_passports p on p.service_id=s.id where a.id=${appointmentId}`;
  return row && availablePreset(sql, row);
}
export async function previousPreset(sql: TransactionSql, appointmentId: string) {
  const [row] = await sql<Source[]>`select s.name as service,(c.amount_sum+c.discount_sum)::text as price,
    m.product_id as product, m.milli from glow.appointments a join glow.visits v on v.client_id=a.client_id
    join glow.charges c on c.visit_id=v.id and c.service_id is not null and c.reversal_of is null
      and not exists (select from glow.charges r where r.reversal_of=c.id)
    join glow.services s on s.id=c.service_id
    left join lateral (select b.product_id,
      -sm.quantity_milli as milli
      from glow.stock_movements sm join glow.batches b on b.id=sm.batch_id
      where sm.visit_id=v.id and sm.reversal_of is null and not exists (select from glow.stock_movements r where r.reversal_of=sm.id)
      order by sm.id limit 1) m on true
    where a.id=${appointmentId} and v.visited_on <= least(a.scheduled_on,glow.business_date())
    and (v.appointment_id is distinct from a.id)
    and (v.visited_on < a.scheduled_on or not exists (select from glow.appointments old
      where old.id=v.appointment_id and old.scheduled_on=a.scheduled_on and old.scheduled_at >= a.scheduled_at))
    order by v.visited_on desc,(select scheduled_at from glow.appointments where id=v.appointment_id) desc nulls last,v.id desc limit 1`;
  return row && { preset: await availablePreset(sql, row), needsBatch: !!row.product };
}
