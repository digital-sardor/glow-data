import type { ClientRecord, ClientStatus, ClientSummary } from "./clients";

const DAY = 86_400_000;
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);

/** Сколько дней до ближайшего дня рождения от today (29 февраля — 28-го в невисокосный год). */
export function birthdayIn(birthday: string | null, today: string) {
  if (!birthday) return null;
  const year = Number(today.slice(0, 4));
  const at = (y: number) => {
    const leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
    const md = birthday.slice(5) === "02-29" && !leap ? "02-28" : birthday.slice(5);
    return `${y}-${md}`;
  };
  const days = daysBetween(today, at(year));
  return days >= 0 ? days : daysBetween(today, at(year + 1));
}

/** Статус считается сам по визитам, плану и записям — косметолог его не ведёт руками. */
export function summarize(record: ClientRecord, today: string): ClientSummary {
  const interval = record.visits >= 2 && record.first && record.last
    ? Math.round(daysBetween(record.first, record.last) / (record.visits - 1)) : null;
  const rhythm = Math.max(14, interval ?? 45);
  // Запас: неделя или четверть ритма — чтобы не торопить того, кто опаздывает на пару дней.
  const dueAfter = rhythm + Math.max(7, Math.round(rhythm / 4));
  const daysSince = record.last ? daysBetween(record.last, today) : null;
  let status: ClientStatus;
  if (record.planName && (record.planDone ?? 0) < (record.planTotal ?? 0)) status = "course";
  // «Новый» (D-043) — первый визит в последние 30 дней, как в сводке над списком и в «Аналитике».
  else if (record.visits === 0 || (record.first !== null && daysBetween(record.first, today) <= 29)) status = "new";
  else if (record.nextDay) status = "regular";
  else if ((daysSince ?? 0) > Math.max(120, rhythm * 3)) status = "lost";
  else if ((daysSince ?? 0) >= dueAfter) status = "due";
  else status = "regular";
  const revenue = Number(record.revenue);
  return {
    ...record, status, interval, rhythm, dueAfter, daysSince, daysFirst: record.first ? daysBetween(record.first, today) : null, birthdayIn: birthdayIn(record.birthday, today),
    avgCheck: record.visits ? Math.round(revenue / record.visits) : null,
  };
}
