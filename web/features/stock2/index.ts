import { cache } from "react";
import type { TransactionSql } from "postgres";
import { InputError } from "../../lib/practice";
import { toMilli } from "./quantity";
export { toMilli, formatQty } from "./quantity";

export function readUseMilli(data: FormData) {
  try {
    const milli = toMilli(String(data.get("quantity") ?? ""));
    if (!milli) throw new RangeError("Укажите количество больше нуля.");
    if (milli > 100_000_000) throw new RangeError("Укажите не больше 100 000 единиц.");
    return milli;
  } catch (error) { throw new InputError((error as Error).message); }
}

export async function consume(sql: TransactionSql, use: { batchId: string; milli: number; clientId: string; visitId: string; day: string }) {
  const [row] = await sql<{ id: string }[]>`select glow.stock2_consume(${use.batchId}, ${use.day}::date, ${use.milli}, ${use.clientId}, ${use.visitId}) as id`;
  return row.id;
}

export const listUsableBatches = cache(async (sql: TransactionSql, day: string) => {
  return sql<{ id: string; productId: string; name: string; series: string; quantity: string; unit: string; cost: string; balanceMilli: string; valueSum: string; expiry: string }[]>`
    select b.id, b.product_id as "productId", product.name,b.series,trim_scale(least(sum(p.milli),history.available)/1000.0)::text as quantity,
      balance.quantity_milli::text as "balanceMilli",balance.value_sum::text as "valueSum",
      product.unit,b.unit_cost_sum::text as cost,min(p.expiry)::text as expiry
    from glow.batches b join glow.products product on product.id=b.product_id
    join glow.stock2_portions p on p.batch_id=b.id
    join glow.stock2_balances balance on balance.id=b.id
    cross join lateral (select glow.available_at(b.id,${day}::date) as available) history
    where history.available>0 and p.milli>0 and p.expiry>=${day}::date and (p.opened_on is null or p.opened_on<=${day}::date)
    group by b.id,b.product_id,product.name,b.series,product.unit,b.unit_cost_sum,balance.quantity_milli,balance.value_sum,history.available order by min(p.expiry),product.name,b.series,b.id`;
});

export { shoppingList } from "./forecast";
