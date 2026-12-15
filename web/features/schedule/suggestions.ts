import type { TransactionSql } from "postgres";
import { freeSlots } from "./data";
import { addDays, minutesOf, type ScheduleRules } from "./time";

export async function gapSuggestions(sql: TransactionSql, from: string, minutes: number) {
  const slots = await freeSlots(from, addDays(from, 6), minutes, sql);
  return [...new Set(slots.map(slot => slot.date))].map(date => ({
    date,
    slots: slots.filter(slot => slot.date === date && !slot.leavesShortGap)
      .sort((a, b) => Number(b.tight) - Number(a.tight) || a.time.localeCompare(b.time)).slice(0, 6),
  })).filter(day => day.slots.length);
}

/** Недели проверяем по порядку. Отпуск любой длины пропускаем одним шагом. */
export async function nextFreeSlot(sql: TransactionSql, from: string, minutes: number, rules: ScheduleRules, today?:string) {
  const fits = (start: string | null, end: string | null) =>
    !!start && !!end && minutesOf(end) - minutesOf(start) >= minutes;
  const weekly = rules.weekly.some(day => fits(day.from, day.to));
  let day = from;
  while (day <= "9999-12-31") {
    const exception = rules.exceptions.find(row => row.start <= day && day <= row.end);
    if (exception && (exception.kind !== "hours" || !fits(exception.from, exception.to))) {
      if (exception.end === "9999-12-31") return null;
      day = addDays(exception.end, 1);
      continue;
    }
    if (!weekly && !exception) {
      const next = rules.exceptions.find(row => row.start >= day && row.kind === "hours" && fits(row.from, row.to));
      if (!next) return null;
      day = next.start;
    }
    const end = day < "9999-12-25" ? addDays(day, 6) : "9999-12-31";
    const slots = await freeSlots(day, end, minutes, sql);
    const first = slots[0];
    if (first) {
      if (first.date !== today) return first;
      // Когда день уже идёт, предлагаем ближайшую четверть часа в том же окне.
      // Если приём в неё уже не поместится, сохраняем раннее начало.
      const start = minutesOf(first.time);
      const rounded = Math.ceil(start / 15) * 15;
      return slots.find(s => s.date === first.date && minutesOf(s.time) === rounded &&
        rounded - start < minutes) ?? first;
    }
    if (end === "9999-12-31") return null;
    day = addDays(end, 1);
  }
  return null;
}
