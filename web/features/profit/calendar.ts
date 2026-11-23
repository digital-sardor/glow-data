import type { TransactionSql } from "postgres";
import { capacity } from "../schedule/data";

export async function workCalendar(sql: TransactionSql, month: string) {
  const calendar = await capacity(month.slice(0, 7), sql);
  return calendar.days
    .filter((day) => day.totalMinutes > 0)
    .map((day) => ({
      day: day.date,
      minutes: day.totalMinutes,
      start: day.hours!.from,
      end: day.hours!.to,
    }));
}
