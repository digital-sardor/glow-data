import type { TransactionSql } from "postgres";
import { freeSlots } from "./data";
import { addDays } from "./time";

export async function gapSuggestions(sql: TransactionSql, from: string, minutes: number) {
  const slots = await freeSlots(from, addDays(from, 6), minutes, sql);
  return [...new Set(slots.map(slot => slot.date))].map(date => ({
    date,
    slots: slots.filter(slot => slot.date === date && !slot.leavesShortGap)
      .sort((a, b) => Number(b.tight) - Number(a.tight) || a.time.localeCompare(b.time)).slice(0, 6),
  })).filter(day => day.slots.length);
}
