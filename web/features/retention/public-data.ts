import { createHash } from "node:crypto";
import type { TransactionSql } from "postgres";
import { db } from "../../lib/db";
import { can, features } from "../../lib/features";

export type PublicKind = "booking" | "review";
export const publicFeature = { booking: "publicBooking", review: "publicReview" } as const;
export const publicDigest = (token: string) => createHash("sha256").update(token).digest("hex");

type PublicLink = { id: string; appointment_id: string; client_id: string; visit_id: string | null; public_address: string; public_note: string };

export async function withPublicLink<T>(token: string, kind: PublicKind, read: (sql: TransactionSql, link: PublicLink) => Promise<T>) {
  const feature = publicFeature[kind];
  if (!features[feature].ready || !/^[a-f0-9]{64}$/.test(token)) return null;
  const digest = publicDigest(token);
  return await db().begin(async sql => {
    const [scope] = await sql<{ cabinet_id: string | null }[]>`select glow.retention_public_resolve(${digest}, ${kind}) as cabinet_id`;
    if (!scope.cabinet_id) return null;
    await sql`select set_config('glow.cabinet_id', ${scope.cabinet_id}, true)`;
    if (!await can(feature, sql)) return null;
    const [link] = await sql<PublicLink[]>`
      select id, appointment_id, client_id, visit_id, public_address, public_note
      from glow.retention_public_links
      where token_hash = ${digest} and kind = ${kind} and revoked_at is null and expires_at > now()`;
    if (!link) return null;
    return await read(sql, link);
  }) as T | null;
}

export async function publicBooking(sql: TransactionSql, link: PublicLink) {
  const [booking] = await sql<{
    date: string; time: string; start: string; end: string; confirmed: boolean;
  }[]>`
    select a.scheduled_on::text as date, to_char(a.scheduled_at, 'HH24:MI') as time,
      to_char(((a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent') at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"') as start,
      to_char((((a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent')
        + least(1440, coalesce(nullif(to_jsonb(a)->>'duration_minutes', '')::int, s.minutes, 60)) * interval '1 minute')
        at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"') as "end",
      nullif(to_jsonb(a)->>'confirmed_at', '') is not null as confirmed
    from glow.retention_public_links l join glow.appointments a on a.id = l.appointment_id
    left join glow.services s on s.id = a.service_id
    where l.id = ${link.id} and l.revoked_at is null and l.expires_at > now()
      and (a.scheduled_on, a.scheduled_at, a.service_id) is not distinct from (l.scheduled_on, l.scheduled_at, l.service_id)
      and a.status = 'booked' and (a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent' > now()
      and not exists (select from glow.visits v where v.appointment_id = a.id)`;
  return booking && { ...booking, address: link.public_address, note: link.public_note };
}

export async function publicReview(sql: TransactionSql, link: PublicLink) {
  const [row] = await sql<{ submitted: boolean }[]>`
    select exists (select from glow.retention_reviews r where r.visit_id = v.id) as submitted
    from glow.visits v join glow.retention_public_links l on l.visit_id = v.id
    where l.id = ${link.id} and l.revoked_at is null and l.expires_at > now()
      and v.appointment_id = l.appointment_id and v.visited_on <= glow.business_date()`;
  return row ?? null;
}

export function icsDownload(token: string, start: string, end: string) {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Glow Data//Booking//RU", "BEGIN:VEVENT",
    `UID:${publicDigest(token).slice(0, 32)}@glow-data`, `DTSTAMP:${stamp}`, `DTSTART:${start}`, `DTEND:${end}`,
    "SUMMARY:Приём", "CLASS:PRIVATE", "END:VEVENT", "END:VCALENDAR", ""];
  return "data:text/calendar;charset=utf-8," + encodeURIComponent(lines.join("\r\n"));
}
