import type { TransactionSql } from "postgres";
import { schedulePeriod } from "./data";
import { addDays, freeIntervals, minutesOf, timeOf } from "./time";

type WaitingRow = {
  id: string; client_id: string; name: string; start: string | null; end: string | null; minutes: number; note: string;
};

export async function waitingList(sql: TransactionSql, from: string) {
  const last = addDays(from, 13);
  const [{ days, clock }, entries] = await Promise.all([
    schedulePeriod(sql, from, last),
    sql<WaitingRow[]>`select w.id, w.client_id, c.name, w.earliest_on::text as start, w.latest_on::text as end, w.minutes, w.note
      from glow.schedule_waitlist w join glow.clients c on c.cabinet_id = w.cabinet_id and c.id = w.client_id
      where w.resolved_at is null order by w.latest_on nulls last, w.added_at, w.id`,
  ]);
  const openings = days.flatMap(day => !day.hours || day.date < clock.day ? [] : [{
    date: day.date,
    intervals: freeIntervals(day.hours, day.busy, day.date === clock.day ? minutesOf(clock.time) + 1 : 0),
  }]);
  return entries.map(entry => {
    for (const { date, intervals } of openings) {
      if ((entry.start && date < entry.start) || (entry.end && date > entry.end)) continue;
      const fit = intervals.find(interval => interval.end - interval.start >= entry.minutes);
      if (fit) return { ...entry, expired: false, suggestion: { date, time: timeOf(fit.start) } };
    }
    return { ...entry, expired: Boolean(entry.end && entry.end < clock.day), suggestion: null };
  });
}
