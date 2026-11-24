import type { TransactionSql } from "postgres";
import type { capacity } from "./data";
import { freeIntervals, minutesOf } from "./time";

export async function reliability(sql: TransactionSql, clientId: string) {
  const [row] = await sql<{ attended: number; missed: number; late: number; unknown: number }[]>`
    with history as (
      select a.status, a.schedule_status_at,
        ((a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent') as starts_at,
        exists (select from glow.visits v where v.cabinet_id = a.cabinet_id and v.appointment_id = a.id) as attended
      from glow.appointments a where a.client_id = ${clientId}
    )
    select count(*) filter (where attended)::int as attended,
      count(*) filter (where not attended and status = 'no_show' and starts_at <= now())::int as missed,
      count(*) filter (where not attended and status = 'cancelled' and schedule_status_at > starts_at - interval '24 hours')::int as late,
      count(*) filter (where not attended and status = 'cancelled' and schedule_status_at is null)::int as unknown from history`;
  const known = row.attended + row.missed + row.late;
  return { ...row, percent: known ? Math.round(100 * row.attended / known) : null };
}

/** Клиентки с неявками или поздними отменами — для пометки в листе записи (Pro «Надёжность клиентки»).
    Те же правила, что у reliability(), одним запросом на кабинет. */
export async function reliabilityFlags(sql: TransactionSql) {
  return sql<{ client_id: string; attended: number; missed: number; late: number }[]>`
    with flagged as (
      select a.client_id,
        count(*) filter (where a.status='no_show')::int as missed,
        count(*) filter (where a.status='cancelled')::int as late
      from glow.appointments a
      where ((a.status='no_show' and (a.scheduled_on+a.scheduled_at) at time zone 'Asia/Tashkent' <= now())
          or (a.status='cancelled' and a.schedule_status_at > (a.scheduled_on+a.scheduled_at) at time zone 'Asia/Tashkent' - interval '24 hours'))
        and not exists(select from glow.visits v where v.cabinet_id=a.cabinet_id and v.appointment_id=a.id)
      group by a.client_id
    )
    select f.*, (select count(*)::int from glow.visits v join glow.appointments a on a.id=v.appointment_id
      where a.client_id=f.client_id) as attended from flagged f`;
}

export async function emptyHoursValue(sql: TransactionSql, { days, clock }: Awaited<ReturnType<typeof capacity>>) {
  const minutes = days.reduce((sum, day) => {
    if (!day.hours || day.date < clock.day) return sum;
    const earliest = day.date === clock.day ? minutesOf(clock.time) + 1 : 0;
    return sum + freeIntervals(day.hours, day.busy, earliest).reduce((total, gap) => total + gap.end - gap.start, 0);
  }, 0);
  if (!minutes) return { minutes, value: null };
  const [sample] = await sql<{ minutes: string; revenue: string }[]>`
    with completed as (
      select v.id, v.cabinet_id, least(1440, coalesce(a.duration_minutes, s.minutes, 60)) as minutes
      from glow.visits v join glow.appointments a on a.cabinet_id = v.cabinet_id and a.id = v.appointment_id
      left join glow.services s on s.cabinet_id = a.cabinet_id and s.id = a.service_id
      where v.visited_on between glow.business_date() - 89 and glow.business_date()
    ), charged as (
      select c.id, c.minutes, sum(ch.amount_sum) as sum
      from completed c join glow.charges ch on ch.cabinet_id = c.cabinet_id and ch.visit_id = c.id
      where ch.recorded_on <= glow.business_date() group by c.id, c.minutes
    )
    select coalesce(sum(minutes), 0)::text as minutes, coalesce(sum(sum), 0)::text as revenue from charged`;
  const sampleMinutes = BigInt(sample.minutes);
  if (!sampleMinutes) return { minutes, value: null };
  const zero = BigInt(0);
  const revenue = BigInt(sample.revenue);
  return { minutes, value: ((revenue > zero ? revenue : zero) * BigInt(minutes) + sampleMinutes / BigInt(2)) / sampleMinutes };
}
