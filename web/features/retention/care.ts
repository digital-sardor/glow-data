import { pageRead } from "../../lib/page-read";
import type { TransactionSql } from "postgres";
import { can } from "../../lib/features";
import { inCabinet } from "../../lib/session";
import { businessClock } from "../../lib/practice";
import { dateText } from "../../lib/dates";
import { freeSlots } from "../schedule";
import { addDays } from "../schedule/time";
import type { ContactItem } from "./data";
import { uzbekWindow } from "./uzbek";
import type { CareKey, Localization } from "./messages";

export const readCare = pageRead(async function readCare(sql: TransactionSql, date?: string): Promise<(ContactItem & { kind: CareKey; visitId: string })[]> {
  const rows = await sql<{ clientId: string; name: string; phone: string; channel: string; serviceName: string;
    visitId: string; kind: CareKey; due: string }[]>`
    select client_id as "clientId", name, phone, channel, service_name as "serviceName", visit_id as "visitId", kind, due::text
    from glow.retention_care_due(coalesce(${date ?? null}::date, glow.business_date()))`;
  return rows.map(row => ({ ...row, amount: null, amountLabel: null, detail: "", lastSent: null }));
});

export async function careList(date?: string) {
  return await inCabinet(async sql => await can("followup", sql) ? readCare(sql, date) : []) ?? [];
}

export async function messageWindows(sql: TransactionSql, names: (string | null)[]): Promise<Record<string, Localization>> {
  if (!names.some(Boolean) || !await can("followup", sql) || !await can("schedule", sql)) return {};
  const {day:today} = await businessClock(sql);
  const services = await sql<{ name: string; minutes: number }[]>`
    select s.name, least(1440, s.minutes + coalesce(p.buffer_minutes, 0)) as minutes from glow.services s
    left join glow.service_passports p on p.service_id = s.id
    where s.name = any(${[...new Set(names.filter((name): name is string => !!name))]}::text[]) and s.minutes is not null`;
  const durations = new Map<number, Promise<Localization>>();
  const end = addDays(today, 7);
  return Object.fromEntries(await Promise.all(services.map(async ({ name, minutes }) => {
    let text = durations.get(minutes);
    if (!text) {
      text = freeSlots(today, end, minutes, sql).then(slots => {
        const firstPerDay = new Map<string, string>();
        for (const slot of slots) {
          if (!firstPerDay.has(slot.date)) firstPerDay.set(slot.date, slot.time);
          if (firstPerDay.size === 2) break;
        }
        const days = [...firstPerDay];
        const ru = days.map(([date, time]) => `${dateText(date)} в ${time}`).join(" или ");
        const uz = days.map(([date, time]) => uzbekWindow(date, time)).join(" yoki ");
        return { ru, uz };
      });
      durations.set(minutes, text);
    }
    return [name, await text] as const;
  })));
}

export type Totals = { sent: number; answered: number; booked: number; attended: number; revenue: number };

export async function touchTotals(sql: TransactionSql): Promise<Totals> {
  const [row] = await sql<{ sent: number; answered: number; booked: number; attended: number; revenue: string }[]>`
    select count(*)::int as sent, count(*) filter (where answered)::int as answered,
      count(appointment_id)::int as booked, count(visit_id)::int as attended, coalesce(sum(revenue), 0)::text as revenue
    from glow.retention_touch_results(glow.business_date())`;
  return { ...row, revenue: Number(row.revenue) };
}

export async function touchJournal(sql: TransactionSql, clientId: string) {
  return sql<{ id: string; answered: boolean; appointmentId: string | null; visitId: string | null;
    appointments: { id: string; date: string; time: string; service: string | null }[] }[]>`
    select t.id, t.answered_at is not null as answered, o.appointment_id as "appointmentId", result.visit_id as "visitId",
      coalesce((
        select json_agg(json_build_object('id', a.id, 'date', a.scheduled_on::text, 'time', to_char(a.scheduled_at, 'HH24:MI'), 'service', s.name)
          order by a.scheduled_on desc, a.scheduled_at desc)
        from glow.appointments a left join glow.services s on s.id = a.service_id
        where a.client_id = t.client_id and a.created_at >= t.sent_at and a.status = 'booked'
          and not exists (select from glow.retention_outcomes other where other.appointment_id = a.id and other.touch_id <> t.id)
      ), '[]'::json) as appointments
    from glow.retention_touches t left join glow.retention_outcomes o on o.touch_id = t.id
    left join glow.retention_touch_results(glow.business_date()) result on result.touch_id = t.id
    where t.client_id = ${clientId} order by t.sent_at desc, t.id desc limit 30`;
}
