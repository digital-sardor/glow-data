import type { TransactionSql } from "postgres";
import { businessClock, dateText, money } from "../../lib/practice";
import { can } from "../../lib/features";
import { minutesOf, addDays } from "../schedule/time";
import { appointmentUrl, dayUrl, openBookings } from "./bookings";
import { milestones } from "./week-data";

export type DayNotice = {
  key: string;
  title: string;
  detail: string;
  href: string;
  label: string;
};

export async function notices(sql: TransactionSql) {
  const { day, time } = await businessClock(sql);
  const rows = await openBookings(sql, day);
  const close = await can("closeDay", sql);
  const events: DayNotice[] = [];
  for (const row of rows) {
    if (row.date === day && minutesOf(row.time) + row.minutes <= minutesOf(time)) {
      events.push({
        key: `open:${row.id}:${day}:${row.time}`,
        title: "Приём ожидает закрытия",
        detail: `${row.name} · ${row.time}`,
        href: appointmentUrl(row.id),
        label: "Открыть приём",
      });
    } else if (row.date > day && row.mayContact && !row.reminded) {
      events.push({
        key: `remind:${row.id}:${row.date}:${row.time}`,
        title: "Завтра запись",
        detail: `${row.name} · ${row.time}`,
        href: close ? dayUrl(day, "reminder-" + row.id) : appointmentUrl(row.id),
        label: close ? "К напоминанию" : "К записи",
      });
    }
  }
  if (close) {
    const [cash] = await sql<{ id: string; difference: string; expected: string }[]>`
      select c.id, (c.counted_sum-(c.opening_sum+d.incoming-d.outgoing-d.expenses))::text as difference,
        (c.opening_sum+d.incoming-d.outgoing-d.expenses)::text as expected
      from glow.cash_checks c cross join glow.cash_day(${day}) d where c.checked_on=${day}
      order by c.created_at desc,c.id desc limit 1`;
    if (cash && Number(cash.difference) !== 0)
      events.unshift({
        key: `cash:${cash.id}:${cash.expected}`,
        title: "Проверить наличные",
        detail: `Разница с последним пересчётом ${money(cash.difference)}`,
        href: dayUrl(day, "day-cash"),
        label: "Сверить кассу",
      });
  }
  if (await can("weekSummary", sql)) {
    const recent = (await milestones(sql, day)).filter((m) => m.day >= addDays(day, -6));
    for (const m of recent)
      events.push({
        key: `milestone:${m.key}:${m.day}`,
        title: m.title,
        detail: `Веха кабинета · ${dateText(m.day)}`,
        href: dayUrl(day, "day-milestones"),
        label: "Посмотреть",
      });
  }
  const read = events.length
    ? await sql<{ event_key: string }[]>`select event_key from glow.dayplan_reads
    where event_key=any(${events.map((e) => e.key)}::text[])`
    : [];
  const seen = new Set(read.map((r) => r.event_key));
  return events.map((e) => ({ ...e, unread: !seen.has(e.key) }));
}
