import { pageRead } from "../../lib/page-read";
import type { TransactionSql } from "postgres";
import { InputError, validDay } from "../../lib/practice";
import { workHours } from "../schedule/data";
import { dateRange, minutesOf, monthRange, scheduleFor } from "../schedule/time";

export const workCalendar = pageRead(async function workCalendar(sql: TransactionSql, month: string) {
  const key = month.slice(0, 7);
  if (!/^\d{4}-\d{2}$/.test(key) || !validDay(key + "-01")) throw new InputError("Проверьте месяц.");
  const { from, to } = monthRange(key);
  // cashDay and the monthly report both post from these dates in this transaction.
  await sql`select glow.lock_cabinet()`;
  const rules = await workHours(from, to, sql, true);
  return dateRange(from, to).flatMap(day => {
    const { hours } = scheduleFor(day, rules);
    if (!hours) return [];
    const minutes = minutesOf(hours.to) - minutesOf(hours.from);
    return minutes > 0 ? [{ day, minutes, start: hours.from, end: hours.to }] : [];
  });
});
