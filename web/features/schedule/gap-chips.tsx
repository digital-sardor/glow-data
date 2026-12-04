"use client";

import { Icon } from "../../components/ui";

import { useCan } from "../tier/client";
import { freeIntervals, minutesOf, occupiedIntervals, scheduleFor, timeOf, type ScheduleRules } from "./time";

type Busy = { day: string; time: string; minutes: number };

/** Свободные окна дня без «дыр»: сначала время впритык к соседним записям, потом остальное; не больше четырёх.
    Считается по графику и занятости, которые лист записи уже получил, — без отдельного запроса. */
export function gapTimes(day: string, rules: ScheduleRules, busy: Busy[], minutes: number, earliest = 0) {
  const { hours } = scheduleFor(day, rules);
  if (!hours || minutes < 1) return [];
  const taken = occupiedIntervals(day, busy.map(item => ({ date: item.day, time: item.time, minutes: item.minutes || 60 })));
  const options: { start: number; tight: boolean }[] = [];
  for (const gap of freeIntervals(hours, taken, earliest)) {
    const first = Math.ceil(gap.start / 5) * 5, last = Math.floor((gap.end - minutes) / 5) * 5;
    if (last < first) continue;
    const starts = new Set([first, last]);
    for (let start = Math.ceil(first / 15) * 15; start <= last; start += 15) starts.add(start);
    for (const start of starts) {
      const before = start - gap.start, after = gap.end - minutes - start;
      // Короткий хвост в 5–20 минут никого не вместит — такое время не предлагаем.
      if ((before > 5 && before <= 20) || (after > 5 && after <= 20)) continue;
      options.push({ start, tight: before <= 5 || after <= 5 });
    }
  }
  return options.sort((a, b) => Number(b.tight) - Number(a.tight) || a.start - b.start)
    .slice(0, 4).map(item => timeOf(item.start)).sort();
}

/** Чипы свободного времени под датой и временем в листе записи (Pro, «Свободные окна»). */
export function GapChips({ day, rules, busy, minutes, today, now, value, onPick }: {
  day: string; rules: ScheduleRules | null; busy: Busy[]; minutes: number; today: string; now: string;
  value: string; onPick: (time: string) => void;
}) {
  const open = useCan("scheduleGaps");
  if (!open || !rules || !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < today) return null;
  const earliest = day === today ? Math.ceil((minutesOf(now) + 1) / 15) * 15 : 0;
  const times = gapTimes(day, rules, busy, minutes, earliest);
  if (!times.length) return null;
  return <div className="gap-chips" role="group" aria-label="Свободное время в этот день">
    <span className="gap-chips-label">Свободно</span>
    <div className="chips">
      {times.map(time => <button key={time} type="button" className="chip gap-time" aria-pressed={value === time} onClick={() => onPick(time)}>{value === time && <Icon name="check" />}{time}</button>)}
    </div>
  </div>;
}
