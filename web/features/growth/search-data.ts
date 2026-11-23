import type { TransactionSql } from "postgres";

export type SearchResult = { id: string; kind: "client" | "appointment" | "service" | "stock"; name: string; note: string | null; href: string };

export async function findInCabinet(sql: TransactionSql, term: string): Promise<SearchResult[]> {
  const query = term.toLocaleLowerCase("ru");
  const digits = term.replace(/\D/g, "");
  const phone = /^[+\d\s()-]+$/u.test(term) && digits.length >= 3 ? digits : "";
  const rows = await sql<Omit<SearchResult, "href">[]>`
    (select id, 'client' as kind, name, nullif(phone, '') as note
     from glow.clients where archived_at is null and (
       strpos(lower(name), ${query}) > 0
       or (${phone} <> '' and strpos(regexp_replace(phone,'[^0-9]','','g'), ${phone}) > 0))
     order by name, id limit 5)
    union all
    (select a.id, 'appointment', c.name, concat(to_char(a.scheduled_on, 'DD.MM.YYYY'), ' · ',
       to_char(a.scheduled_at, 'HH24:MI'), case when s.name is not null then ' · ' || s.name end)
     from glow.appointments a join glow.clients c on c.cabinet_id = a.cabinet_id and c.id = a.client_id
     left join glow.services s on s.cabinet_id = a.cabinet_id and s.id = a.service_id
     where strpos(lower(concat_ws(' ',c.name,s.name,a.scheduled_on::text,to_char(a.scheduled_on,'DD.MM.YYYY'))),${query}) > 0
     order by a.scheduled_on desc, a.scheduled_at desc, a.id limit 5)
    union all
    (select id, 'service', name, null from glow.services where strpos(lower(name), ${query}) > 0
     order by name, id limit 5)
    union all
    (select id, 'stock', name, null from glow.products where strpos(lower(name), ${query}) > 0
     order by name, id limit 5)`;
  return rows.map(row => ({ ...row, href: {
    client: `/cabinet/clients/${row.id}`,
    appointment: `/cabinet/appointments/${row.id}`,
    service: `/cabinet/settings/services?service=${row.id}`,
    stock: `/cabinet/stock?open=${row.id}`,
  }[row.kind] }));
}
