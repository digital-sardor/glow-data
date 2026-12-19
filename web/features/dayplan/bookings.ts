import { pageRead } from "../../lib/page-read";
import type { TransactionSql } from "postgres";
import { features } from "../../lib/features";
import { addDays, minutesOf } from "../schedule/time";

export type Booking = {
  id: string;
  clientId: string;
  name: string;
  date: string;
  time: string;
  minutes: number;
  service: string | null;
  price: number | null;
  phone: string;
  channel: string;
  mayContact: boolean;
  reminded: boolean;
  contraindications: string;
  note: string | null;
  product: string | null;
  norm: number | null;
  unit: string | null;
  avatarPhoto: string | null;
  avatarHash: string | null;
};

export const openBookings = pageRead(async function openBookings(sql: TransactionSql, day: string, includeYesterday = false) {
  const rows = await sql<(Omit<Booking, "price"> & { price: string | null })[]>`
    select a.id, a.client_id as "clientId", c.name, a.scheduled_on::text as date,
      to_char(a.scheduled_at,'HH24:MI') as time, coalesce(a.duration_minutes,s.minutes,60) as minutes,
      s.name as service, coalesce(ps.estimate_sum,${features.plannedPrices.ready ? sql`glow.service_price_on(s.id,a.scheduled_on)` : sql`s.price_sum`})::text as price,
      c.phone, photo.id as "avatarPhoto", photo.thumb_hash as "avatarHash", c.contact_channel as channel, c.contraindications, r.note, p.name as product, p.unit, sp.norm_milli as norm,
      not coalesce(pref.do_not_contact,false) and coalesce(pref.snoozed_until <= ${day}::date,true) as "mayContact",
      (rem.appointment_id is not null or a.confirmed_at is not null) as reminded
    from glow.appointments a join glow.clients c on c.id=a.client_id
    left join glow.plan_steps ps on ps.id=a.plan_step_id
    left join glow.services s on s.id=coalesce(a.service_id,ps.service_id)
    left join glow.service_client_reminders r on r.client_id=c.id
    left join glow.service_passports sp on sp.service_id=s.id
    left join glow.products p on p.id=sp.product_id
    left join glow.retention_preferences pref on pref.client_id=c.id
    left join glow.dayplan_reminders rem on rem.appointment_id=a.id and rem.scheduled_on=a.scheduled_on and rem.scheduled_at=a.scheduled_at
    left join lateral (
      select p.id,p.thumb_hash from glow.photos p left join glow.visits v on v.id=p.visit_id
        left join glow.appointments ap on ap.id=p.appointment_id
      where p.client_id=c.id and p.kind='after' and p.uploaded_at is not null
      order by coalesce(v.visited_on,ap.scheduled_on,(p.created_at at time zone 'Asia/Tashkent')::date) desc,p.created_at desc,p.id
      limit 1
    ) photo on true
    where a.status='booked'  and a.scheduled_on between ${includeYesterday ? addDays(day, -1) : day} and ${addDays(day, 1)}
      and not exists (select from glow.visits v where v.appointment_id=a.id)
    order by a.scheduled_on,a.scheduled_at,a.id`;
  return rows.map((row) => ({ ...row, price: row.price === null ? null : Number(row.price) }));
});

export function nextBooking(rows: Booking[], day: string, time: string) {
  const now = minutesOf(time);
  const usable = rows.filter((row) => row.date <= day);
  const start = (row: Booking) => minutesOf(row.time) - (row.date < day ? 1440 : 0);
  const active = usable.filter((row) => start(row) <= now && start(row) + row.minutes > now);
  return active.at(-1) ?? usable.find((row) => start(row) > now);
}

export const appointmentUrl = (id: string) => `/cabinet/appointments/${id}`;
export const dayUrl = (day: string, section: string) => `/cabinet?day=${day}#${section}`;
