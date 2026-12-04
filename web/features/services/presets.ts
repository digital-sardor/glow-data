import { cache } from "react";
import { listUsableBatches } from "../stock2";
import type { TransactionSql } from "postgres";
import { can, features } from "../../lib/features";
import type { VisitPreset } from "./visit-context";

type Source = { service: string; price: string | null; product: string | null; milli: number | null };
type StockChoice = { id: string; productId: string; quantity: string };
export type PassportChoice = {
  preset: VisitPreset;
  product: string | null;
  unit: string | null;
  norm: number | null;
  from: string | null;
  to: string | null;
};
async function availableStock(sql: TransactionSql, appointmentId: string) {
  const fractional = await can("stock2", sql);
  if (fractional) {
    const [row] =
      await sql`select least(scheduled_on,glow.business_date())::text as day from glow.appointments where id=${appointmentId}`;
    return { fractional, batches: row ? await listUsableBatches(sql, row.day) : [] };
  }
  const batches = await sql<
    StockChoice[]
  >`select id, product_id as "productId",quantity::text from glow.batch_balances
    where expires_on>=glow.business_date() and quantity>0 order by expires_on,name,series,id`;
  return { fractional, batches };
}
function availablePreset(row: Source, stock: { batches: StockChoice[]; fractional: boolean }): VisitPreset {
  const milli = Number(row.milli ?? 0);
  const batch =
    milli > 0 && (stock.fractional || milli % 1000 === 0)
      ? stock.batches.find((b) => b.productId === row.product && Number(b.quantity) * 1000 + 1e-7 >= milli)
      : undefined;
  return {
    service: row.service,
    price: row.price ?? "",
    batch: batch?.id ?? "",
    quantity: batch ? String(milli / 1000).replace(".", ",") : "",
  };
}
export const passportChoices = cache(async (sql: TransactionSql, appointmentId: string) => {
  const rows = await sql<(Source & { unit: string | null; from: string | null; to: string | null })[]>`
    select s.name as service, coalesce(case when ps.service_id=s.id then ps.estimate_sum end,
      ${features.plannedPrices.ready ? sql`glow.service_price_on(s.id,least(a.scheduled_on,glow.business_date()))` : sql`s.price_sum`})::text as price,
      p.product_id as product,t.unit,p.norm_milli as milli,
      greatest(glow.business_date(),least(a.scheduled_on,glow.business_date())+p.repeat_from_days)::text as "from",
      (least(a.scheduled_on,glow.business_date())+p.repeat_to_days)::text as "to"
    from glow.appointments a left join glow.plan_steps ps on ps.id=a.plan_step_id
    cross join glow.service_passports p join glow.services s on s.id=p.service_id
    left join glow.products t on t.id=p.product_id
    left join lateral (
      select max(v.visited_on) as last_used
      from glow.charges charge join glow.visits v on v.id=charge.visit_id
      where charge.service_id=s.id and v.client_id=a.client_id and charge.reversal_of is null
        and not exists(select from glow.charges reversed where reversed.reversal_of=charge.id)
    ) recent on true
    where a.id=${appointmentId} order by recent.last_used desc nulls last,s.name`;
  if (!rows.length) return { items: [], productsByBatch: {} };
  const stock = await availableStock(sql, appointmentId);
  const items = rows.map((r) => ({
    preset: availablePreset(r, stock),
    product: r.product,
    norm: r.milli,
    unit: r.unit,
    from: r.from,
    to: r.to && r.from && r.to >= r.from ? r.to : null,
  }));
  return {
    items,
    productsByBatch: Object.fromEntries(stock.batches.map((b) => [b.id, b.productId])) as Record<string, string>,
  };
});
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
  return (
    row && { preset: availablePreset(row, await availableStock(sql, appointmentId)), needsBatch: !!row.product }
  );
}
