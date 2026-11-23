import type { TransactionSql } from "postgres";
import { InputError } from "../../lib/practice";
import { toMilli } from "./quantity";
export { toMilli, formatQty } from "./quantity";

export function readUseMilli(data: FormData) {
  try {
    const milli = toMilli(String(data.get("quantity") ?? ""));
    if (!milli || milli > 100_000_000) throw new RangeError("Укажите расход больше нуля и не больше 100 000 единиц.");
    return milli;
  } catch (error) { throw new InputError((error as Error).message); }
}

export async function consume(sql: TransactionSql, use: { batchId: string; milli: number; clientId: string; visitId: string; day: string }) {
  const [row] = await sql<{ id: string }[]>`select glow.stock2_consume(${use.batchId}, ${use.day}::date, ${use.milli}, ${use.clientId}, ${use.visitId}) as id`;
  return row.id;
}

export async function listUsableBatches(sql: TransactionSql, day: string) {
  return sql<{ id: string; productId: string; name: string; series: string; quantity: string; unit: string; cost: string; expiry: string }[]>`
    select id, product_id as "productId", name, series, quantity::text, unit, unit_cost_sum::text as cost, expires_on::text as expiry
    from glow.stock2_balances where quantity_milli>0 and expires_on >= ${day}::date order by expires_on, name, series, id`;
}
