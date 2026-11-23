"use client";

import { useEffect, useState } from "react";
import { Input, Row } from "../../components/ui";
import { ScheduleBookingFields } from "../../features/schedule/booking-fields";
import { moveTimes } from "./actions";
import { hasBookingConflict, type AppointmentTime, type ScheduleRules } from "../../features/schedule/time";

export function BookingDateFields({ date, start, rules, minutes, move }: {
  date: string; start: string; rules: ScheduleRules | null; minutes?: number; move?: { id: string; busy: (AppointmentTime & { id: string })[] };
}) {
  const [day, setDay] = useState(date);
  const [time, setTime] = useState(start);
  const [duration, setDuration] = useState(minutes ?? 60);
  const [checked, setChecked] = useState<{ day: string; rows: NonNullable<typeof move>["busy"] | null }>();
  const moving = Boolean(move);
  useEffect(() => {
    if (!moving || !rules || day === date || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    let active = true;
    const timer = window.setTimeout(() => {
      moveTimes(day).then(rows => { if (active) setChecked({ day, rows }); },
        () => { if (active) setChecked({ day, rows: null }); });
    }, 160);
    return () => { active = false; window.clearTimeout(timer); };
  }, [moving, rules, date, day]);
  const rows = day === date ? move?.busy : checked?.day === day ? checked.rows : undefined;
  const overlaps = move && rules && rows && day && time && duration >= 1 && duration <= 1440 &&
    hasBookingConflict(day, time, duration, rows, move.id);
  return <>
    <Row>
      <Input type="date" label={moving ? "Новая дата" : "Дата записи"} name="day" value={day}
        onChange={event => setDay(event.target.value)} required />
      <Input type="time" label={moving ? "Новое время" : "Время записи"} name="time" value={time}
        onChange={event => setTime(event.target.value)} required />
    </Row>
    {rules && <div onChange={event => {
      const input = event.target;
      if (input instanceof HTMLInputElement && input.name === "durationMinutes") setDuration(Number(input.value) || minutes || 60);
    }}><ScheduleBookingFields rules={rules} day={day} time={time} defaultMinutes={minutes}
      initialMinutes={moving ? minutes : undefined} /></div>}
    {overlaps && <p className="field-hint field-warn" role="status">В это время уже есть запись. Перенести можно и так.</p>}
    {rows === null && <p className="field-hint" role="status">Не удалось проверить, свободно ли это время.</p>}
  </>;
}
