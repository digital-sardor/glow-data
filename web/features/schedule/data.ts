import { pageRead } from "../../lib/page-read";
import type { TransactionSql } from "postgres";
import { businessClock, cabinet, InputError, validDay } from "../../lib/practice";
import {
  addDays, dateRange, dayCapacity, freeIntervals, minutesOf, monthRange, occupiedIntervals, scheduleFor, timeOf,
  type ScheduleException, type ScheduleRules, type Workday,
} from "./time";

export type ScheduledAppointment = {
  id: string; date: string; time: string; minutes: number; client: string; service: string | null;
  done: boolean; confirmed: boolean;
};

export async function workHours(from?: string, to?: string, sql?: TransactionSql, fresh = false): Promise<ScheduleRules> {
  if ((from !== undefined && !validDay(from)) || (to !== undefined && !validDay(to)) || (from && to && to < from)) {
    throw new InputError("Проверьте период графика.");
  }
  const read = async (connection: TransactionSql) => {
    // Financial postings need the calendar as of the cabinet lock. Another
    // slot may already have cached a read before that lock was acquired.
    const [weekly,exceptions] = await Promise.all([
      fresh ? readWeekly(connection) : weeklyHours(connection),
      fresh ? readExceptions(connection,from,to) : exceptionsIn(connection,from,to),
    ]);
    return { weekly: [...weekly], exceptions: [...exceptions] };
  };
  return sql ? read(sql) : cabinet(read);
}

const readWeekly = async (sql: TransactionSql) => await sql<Workday[]>`
  select weekday, to_char(starts_at, 'HH24:MI') as "from", to_char(ends_at, 'HH24:MI') as "to"
  from glow.schedule_week order by weekday`;
const weeklyHours = pageRead(readWeekly);

const readExceptions = async (sql: TransactionSql, from?:string, to?:string) => await sql<ScheduleException[]>`
  select id, starts_on::text as start, ends_on::text as end, kind,
    to_char(starts_at, 'HH24:MI') as "from", to_char(ends_at, 'HH24:MI') as "to"
  from glow.schedule_exceptions
  where ends_on >= coalesce(${from ?? null}::date, '-infinity'::date)
    and starts_on <= coalesce(${to ?? null}::date, 'infinity'::date)
  order by starts_on`;
const exceptionsIn = pageRead(readExceptions);

export const scheduleAppointments = pageRead(async function scheduleAppointments(sql: TransactionSql, from: string, to: string) {
  return sql<ScheduledAppointment[]>`
    select id,day::text as date,to_char(scheduled_at,'HH24:MI') as time,
      least(1440,coalesce(duration_minutes,service_minutes,60)) as minutes,client_name as client,
      coalesce((select s.name from glow.charges ch join glow.services s on s.id=ch.service_id
                where ch.visit_id=a.visit_id and ch.reversal_of is null order by ch.id limit 1),a.service_name) as service,
      visit_id is not null as done,confirmed_at is not null as confirmed
    from glow.scheduled_rows(${from},${to}) a where status='booked' order by day,scheduled_at,id`;
});

export async function schedulePeriod(sql: TransactionSql, from: string, to: string) {
  const [rules, appointments, clock] = await Promise.all([
    workHours(from, to, sql), scheduleAppointments(sql, addDays(from, -1), to), businessClock(sql),
  ]);
  const days = dateRange(from, to).map(date => {
    const { hours, off } = scheduleFor(date, rules);
    const busy = occupiedIntervals(date, appointments);
    return { date, hours, off, busy, ...dayCapacity(hours, busy), appointments: appointments.filter(item => item.date === date) };
  });
  return { days, clock };
}

export async function capacity(month: string, sql?: TransactionSql) {
  if (!/^\d{4}-\d{2}$/.test(month) || !validDay(month + "-01")) throw new InputError("Проверьте месяц.");
  const { from, to } = monthRange(month);
  const read = async (connection: TransactionSql) => {
    const period = await schedulePeriod(connection, from, to);
    const workdays = period.days.filter(day => day.hours).length;
    const counts = period.days.reduce((sum, day) => ({
      totalMinutes: sum.totalMinutes + day.totalMinutes,
      bookedMinutes: sum.bookedMinutes + day.bookedMinutes,
      freeMinutes: sum.freeMinutes + day.freeMinutes,
    }), { totalMinutes: 0, bookedMinutes: 0, freeMinutes: 0 });
    return { month, workdays, ...counts, loadPercent: counts.totalMinutes ? Math.round(100 * counts.bookedMinutes / counts.totalMinutes) : null, ...period };
  };
  return sql ? read(sql) : cabinet(read);
}

export type FreeSlot = { date: string; time: string; end: string; start: string; leavesShortGap: boolean; tight: boolean };

export async function freeSlots(from: string, to: string, minutes: number, sql?: TransactionSql): Promise<FreeSlot[]> {
  if (!validDay(from) || !validDay(to) || to < from || to > addDays(from, 365) ||
    !Number.isInteger(minutes) || minutes < 1 || minutes > 1440) throw new InputError("Проверьте период и длительность.");
  const read = async (connection: TransactionSql) => {
    const { days, clock } = await schedulePeriod(connection, from, to);
    return days.flatMap(day => {
      if (!day.hours || day.date < clock.day) return [];
      const earliest = day.date === clock.day ? minutesOf(clock.time) + 1 : 0;
      return freeIntervals(day.hours, day.busy, earliest).flatMap(gap => {
        const last = gap.end - minutes;
        if (last < gap.start) return [];
        const starts = new Set([gap.start, last]);
        for (let start = Math.ceil(gap.start / 15) * 15; start <= last; start += 15) starts.add(start);
        return [...starts].sort((a, b) => a - b).map(start => {
          const before = start - gap.start, after = last - start;
          const time = timeOf(start);
          return {
            date: day.date, time, start: time, end: timeOf(start + minutes),
            leavesShortGap: (before > 0 && before <= 20) || (after > 0 && after <= 20),
            tight: before === 0 || after === 0,
          };
        });
      });
    });
  };
  return sql ? read(sql) : cabinet(read);
}
