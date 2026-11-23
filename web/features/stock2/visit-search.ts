"use server";

import { can } from "../../lib/features";
import { cabinet, dateShort, identifier } from "../../lib/practice";

/** Журнал на большом кабинете не отправляет историю всех клиенток в HTML.
 * Сначала выбирают серию, затем один из последних приёмов или ищут по имени/дате. */
export async function findBatchUses(batch: string, search: string) {
  if (!identifier(batch) || typeof search !== "string" || search.length > 160) return [];
  return cabinet(async sql => {
    if (!await can("batchReactions",sql)) return [];
    const rows = await sql<{id:string; client:string; day:string}[]>`
      select m.id,c.name as client,m.recorded_on::text as day from glow.stock_movements m join glow.clients c on c.id=m.client_id
      where m.batch_id=${batch} and m.visit_id is not null and m.quantity_milli<0 and m.reversal_of is null
      and m.recorded_on<=glow.business_date() and not exists(select from glow.stock_movements r where r.reversal_of=m.id)
      and (strpos(lower(c.name),lower(${search.trim()}))>0 or strpos(to_char(m.recorded_on,'DD.MM.YYYY'),${search.trim()})>0)
      order by m.recorded_on desc,c.name,m.id limit 51`;
    return rows.map(row => ({id:row.id,label:row.client + " · " + dateShort(row.day)}));
  });
}
