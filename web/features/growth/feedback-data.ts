import type { TransactionSql } from "postgres";

export const feedbackLimit = 2000;

export async function writeFeedback(sql: TransactionSql, key: string, body: string) {
  await sql`
    insert into glow.developer_feedback (id, body) values (${key}, ${body})
    on conflict (cabinet_id, id) do nothing`;
}
