"use client";

import { useEffect, useState } from "react";
import { addDays, validDate } from "../../lib/periods";
import { moveTimes } from "./actions";
import type { AppointmentTime } from "../../features/schedule/time";

type Busy = AppointmentTime & { id: string };
type Availability<T> = { day: string; rows: T | null };

// Исходную занятость используем один раз. После смены дня получаем свежие
// данные, а поздние ответы предыдущего запроса игнорируем.
export function useAvailability<T extends Busy>(day: string, initialDay: string, initial: T[] | undefined) {
  const [checked, setChecked] = useState<Availability<T[] | Awaited<ReturnType<typeof moveTimes>>> | undefined>(
    () => initial ? { day: initialDay, rows: initial } : undefined
  );
  const rows = checked?.day === day ? checked.rows : undefined;
  const checking = initial !== undefined && validDate(day) && rows === undefined;
  useEffect(() => {
    if (!checking) return;
    let active = true;
    const timer = window.setTimeout(() => {
      void moveTimes(day).then(
        result => { if (active) setChecked({ day, rows: result }); },
        () => { if (active) setChecked({ day, rows: null }); },
      );
    }, 70);
    return () => { active = false; window.clearTimeout(timer); };
  }, [day, checking]);
  useEffect(() => {
    if (rows !== null) return;
    const retry = () => setChecked(undefined);
    window.addEventListener("online", retry);
    return () => window.removeEventListener("online", retry);
  }, [rows]);
  return { rows, checking, refresh: () => setChecked(undefined) };
}

export function DayChoices({ today, value, onPick }: {
  today: string; value: string; onPick: (day: string) => void;
}) {
  const tomorrow = addDays(today, 1);
  const week = validDate(value) && value < "9999-12-25" ? addDays(value, 7) : null;
  return <div className="chips booking-days" role="group" aria-label="Быстрая смена даты">
    <button type="button" className="chip" aria-pressed={today === value} onClick={() => onPick(today)}>Сегодня</button>
    <button type="button" className="chip" aria-pressed={tomorrow === value} onClick={() => onPick(tomorrow)}>Завтра</button>
    {week && <button type="button" className="chip" title="От выбранной даты" onClick={() => onPick(week)}>+7 дней</button>}
  </div>;
}
