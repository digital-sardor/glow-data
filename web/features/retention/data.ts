import { pageRead } from "../../lib/page-read";
import { can } from "../../lib/features";
import type { TransactionSql } from "postgres";
import { inCabinet } from "../../lib/session";
import { defaultTemplates, messageLink, templateKeys, type MessageClient, type MessageKey, type Reason, type Templates } from "./messages";
import { uzbekTemplates } from "./uzbek";
import { summarizeQueue } from "./queue";

export type ContactItem = MessageClient & {
  clientId: string;
  kind: MessageKey;
  due: string;
  serviceName: string | null;
  visitId: string | null;
  amount: number | null;
  amountLabel: string | null;
  detail: string;
  lastSent: string | null;
};

export type DueItem = ContactItem & { kind: Reason };

export async function readDue(sql: TransactionSql, date?: string, clientId?: string) {
  const activeOnly = !clientId && await can("growthTools", sql);
  const rows = await sql<(Omit<DueItem, "amount"> & { amount: string | null })[]>`
    select client_id as "clientId", name, phone, channel, kind, due::text, service_name as "serviceName",
      visit_id as "visitId", amount::text, amount_label as "amountLabel", detail,
      (last_sent at time zone 'Asia/Tashkent')::date::text as "lastSent"
    from glow.retention_due(coalesce(${date ?? null}::date, glow.business_date()), ${clientId ?? null}::uuid) candidate
    ${activeOnly ? sql`where exists (select from glow.clients c where c.id = candidate.client_id and c.archived_at is null)` : sql``}`;
  return rows.map(row => ({ ...row, amount: row.amount == null ? null : Number(row.amount) }));
}

export async function dueList(date?: string) {
  return await inCabinet(sql => readDue(sql, date)) ?? [];
}

export async function retentionPreview({ date }: { date?: string } = {}) {
  const rows = await dueList(date);
  const count = summarizeQueue(rows).count;
  return { value: count, label: "Клиенток, которым можно предложить вернуться" };
}

export const readTemplates = pageRead(async function readTemplates(sql: TransactionSql) {
  const saved = await sql<{ key: string; body: string }[]>`select key, body from glow.retention_templates`;
  const byKey = new Map(saved.map(row => [row.key, row.body]));
  return Object.fromEntries(templateKeys.map(key => [key, {
    ru: byKey.get(key) ?? defaultTemplates[key], uz: byKey.get(key + "_uz") ?? uzbekTemplates[key],
  }])) as Templates;
});

export async function readContact(sql: TransactionSql, clientId: string) {
  const [client] = await sql<(MessageClient & { muted: boolean; snoozedUntil: string | null })[]>`
    select c.name, c.phone, c.contact_channel as channel,
      coalesce(p.do_not_contact, false) as muted,
      case when p.snoozed_until > glow.business_date() then p.snoozed_until::text end as "snoozedUntil"
    from glow.clients c left join glow.retention_preferences p on p.client_id = c.id where c.id = ${clientId}`;
  if (!client) return null;
  const log = await sql<{ id: string; key: MessageKey; channel: string; date: string; time: string }[]>`
    select id, template_key as key, channel, (sent_at at time zone 'Asia/Tashkent')::date::text as date,
      to_char(sent_at at time zone 'Asia/Tashkent', 'HH24:MI') as time
    from glow.retention_touches where client_id = ${clientId} order by sent_at desc, id desc limit 30`;
  return { ...client, log };
}

export { messageLink };
