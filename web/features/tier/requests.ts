import type { TransactionSql } from "postgres";

export async function pendingRequest(sql: TransactionSql) {
  const [row] = await sql<{ pending: boolean }[]>`select glow.subscription_pending() as pending`;
  return row.pending;
}
