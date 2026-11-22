import type { TransactionSql } from "postgres";

export type Totals = {
  receipts: string; refunds: string; cash: string; revenue: string;
  costs: string; after_costs: string; advance: string; debt: string;
};

export async function totalsFor(sql: TransactionSql, clientId: string | null, from: string, to: string) {
  const [summary] = await sql<Totals[]>`select * from glow.finance_totals(${from}, ${to}, ${clientId})`;
  return summary;
}

export async function clientBalance(sql: TransactionSql, clientId: string) {
  const [summary] = await sql<Totals[]>`
    select * from glow.finance_totals('-infinity'::date, glow.business_date(), ${clientId})`;
  return summary;
}
