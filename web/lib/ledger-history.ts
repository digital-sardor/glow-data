import type { TransactionSql } from "postgres";
import type { paymentMethods } from "./practice";

export type LedgerName = "payments" | "charges" | "stock";
export type ClientEntry = {
  id: string; ledger: "payments" | "charges"; day: string; amount: string; note: string;
  kind: "receipt" | "refund" | "charge"; method: keyof typeof paymentMethods | null; reversible: boolean; reversal: string | null;
};

export function clientEntries(sql: TransactionSql, clientId: string) {
  return sql<ClientEntry[]>`
    select p.id, 'payments' as ledger, p.recorded_on::text as day, p.amount_sum as amount, p.note,
      p.kind, p.method, p.reversal_of as reversal,
      p.reversal_of is null and not exists (select from glow.payments where reversal_of = p.id) as reversible
    from glow.payments p where p.client_id = ${clientId}
    union all
    select c.id, 'charges', c.recorded_on::text, c.amount_sum, coalesce(nullif(c.note, ''), s.name, ''),
      'charge', null, c.reversal_of,
      c.reversal_of is null and not exists (select from glow.charges where reversal_of = c.id)
    from glow.charges c left join glow.services s on s.id = c.service_id where c.client_id = ${clientId}
    order by day desc, id`;
}

export type StockEntry = {
  id: string; name: string; series: string; unit: string; day: string; delta: number;
  amount: string; client: string | null; reversible: boolean; reversal: string | null;
};

export function stockEntries(sql: TransactionSql) {
  return sql<StockEntry[]>`
    select m.id, p.name, b.series, p.unit, m.recorded_on::text as day, m.quantity_delta as delta,
      m.quantity_delta::bigint * m.unit_cost_sum as amount, c.name as client,
      m.reversal_of as reversal, m.reversal_of is null
        and not exists (select from glow.stock_movements where reversal_of = m.id) as reversible
    from glow.stock_movements m join glow.batches b on b.id = m.batch_id
    join glow.products p on p.id = b.product_id left join glow.clients c on c.id = m.client_id
    order by m.recorded_on desc, m.id`;
}
