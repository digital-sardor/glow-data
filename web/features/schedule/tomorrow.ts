import type { TransactionSql } from "postgres";
import { businessClock } from "../../lib/practice";
import { addDays } from "./time";

type TomorrowRow = { id: string; time: string; client: string; service: string | null;
  confirmed: boolean; contraindications: string; product_id: string | null; norm_milli: number | null };

type Stock = { id: string; name: string; unit: string; needed: string; available: string };

export async function tomorrowSummary(sql: TransactionSql, date?: string) {
  const clock = await businessClock(sql);
  if (date && date !== clock.day) return null;
  const day = addDays(clock.day, 1);
  const appointments = await sql<TomorrowRow[]>`
    select a.id, to_char(a.scheduled_at, 'HH24:MI') as time, c.name as client, s.name as service,
      a.confirmed_at is not null as confirmed, c.contraindications, sp.product_id, sp.norm_milli
    from glow.appointments a
    join glow.clients c on c.cabinet_id = a.cabinet_id and c.id = a.client_id
    left join glow.plan_steps st on st.cabinet_id = a.cabinet_id and st.id = a.plan_step_id
    left join glow.services s on s.cabinet_id = a.cabinet_id and s.id = coalesce(a.service_id, st.service_id)
    left join glow.service_passports sp on sp.cabinet_id = s.cabinet_id and sp.service_id = s.id
    where a.scheduled_on = ${day}::date and a.status = 'booked'
      and not exists (select from glow.visits v where v.cabinet_id = a.cabinet_id and v.appointment_id = a.id)
    order by a.scheduled_at, a.id`;
  const need = new Map<string, number>();
  for (const row of appointments) {
    if (row.product_id && row.norm_milli) need.set(row.product_id, (need.get(row.product_id) ?? 0) + row.norm_milli);
  }
  const products = [...need.keys()];
  const available = products.length ? await sql<Omit<Stock, "needed">[]>`
    select p.id, p.name, p.unit, coalesce(sum(q.milli) filter (
      where q.milli > 0 and q.expiry >= ${day}::date and (q.opened_on is null or q.opened_on <= glow.business_date())), 0)::text as available
    from glow.products p left join glow.stock2_portions q on q.product_id = p.id
    where p.id in ${sql(products)} group by p.id, p.name, p.unit order by p.name, p.id` : [];
  const stock: Stock[] = available.map(item => ({ ...item, needed: String(need.get(item.id) ?? 0) }));
  return {
    day, appointments: [...appointments], stock,
    unconfirmed: appointments.filter(row => !row.confirmed).length,
    unknownNorms: appointments.filter(row => !row.product_id).length,
  };
}
