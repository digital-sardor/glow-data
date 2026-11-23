import { randomUUID } from "node:crypto";
import type { TransactionSql } from "postgres";

export const undoDuration = 5000;

export async function changeArchive(sql: TransactionSql, id: string, state: "archive" | "restore") {
  const archived = state === "archive";
  const token = randomUUID();
  const [result] = await sql`
    update glow.clients
    set archived_at = case when ${archived} then clock_timestamp() else null end,
      archive_before_at = archived_at, archive_change_id = ${token}, archive_changed_at = clock_timestamp()
    where id = ${id} and (archived_at is null) = ${archived}
    returning id`;
  return result ? { archived, token, undoMs: undoDuration } : null;
}

export async function undoArchive(sql: TransactionSql, id: string, token: string) {
  const [result] = await sql<{ archived: boolean }[]>`
    update glow.clients
    set archived_at = archive_before_at,
      archive_before_at = null, archive_change_id = null, archive_changed_at = null
    where id = ${id} and archive_change_id = ${token}
      and clock_timestamp() < archive_changed_at + ${undoDuration} * interval '1 millisecond'
    returning archived_at is not null as archived`;
  return result ?? null;
}

export async function archiveEntries(sql: TransactionSql) {
  return sql<{ id: string; name: string; day: string }[]>`
    select id, name, (archived_at at time zone 'Asia/Tashkent')::date::text as day from glow.clients
    where archived_at is not null
    order by archived_at desc, id`;
}
