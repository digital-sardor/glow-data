"use client";

import { useEffect, useState } from "react";
import { Banner, Input, Row } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { ScheduleBookingFields } from "../../features/schedule/booking-fields";
import { moveTimes, reschedule } from "./actions";
import { hasBookingConflict, type AppointmentTime, type ScheduleRules } from "../../features/schedule/time";

export function BookingDateFields({ date, start, rules, minutes, move }: {
  date: string; start: string; rules: ScheduleRules | null; minutes?: number; move?: { id: string; today: string; busy: (AppointmentTime & { id: string })[] };
}) {
  const [day, setDay] = useState(date);
  const [time, setTime] = useState(start);
  const [duration, setDuration] = useState(minutes ?? 60);
  const [checked, setChecked] = useState<{ day: string; rows: NonNullable<typeof move>["busy"] | null } | undefined>(
    move ? { day: date, rows: move.busy } : undefined,
  );
  const moving = Boolean(move);
  const rows = checked?.day === day ? checked.rows : undefined;
  useEffect(() => {
    if (!moving || rows !== undefined || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return;
    let active = true;
    const timer = window.setTimeout(() => {
      moveTimes(day).then(rows => { if (active) setChecked({ day, rows }); },
        () => { if (active) setChecked({ day, rows: null }); });
    }, 160);
    return () => { active = false; window.clearTimeout(timer); };
  }, [moving, rows, day]);
  const overlaps = move && rows && day && time && duration >= 1 && duration <= 1440 &&
    hasBookingConflict(day, time, duration, rows, move.id);
  const fields = <>
    <Row>
      <Input type="date" label={moving ? "Новая дата" : "Дата записи"} name="day" value={day}
        onChange={event => { setDay(event.target.value); setChecked(undefined); }} required />
      <Input type="time" label={moving ? "Новое время" : "Время записи"} name="time" value={time}
        onChange={event => setTime(event.target.value)} required />
    </Row>
    {rules && <div onChange={event => {
      const input = event.target;
      if (input instanceof HTMLInputElement && input.name === "durationMinutes") setDuration(Number(input.value) || minutes || 60);
    }}><ScheduleBookingFields rules={rules} day={day} time={time} defaultMinutes={minutes}
      initialMinutes={moving ? minutes : undefined} /></div>}
  </>;
  if (!move) return fields;
  const checking = /^\d{4}-\d{2}-\d{2}$/.test(day) && rows === undefined;
  const past = day.length === 10 && day < move.today;
  return <MutationForm save={reschedule.bind(null, move.id, date, start)} submit="Перенести" disabled={checking}>
    {fields}
    <div role="status" aria-live="polite" aria-atomic="true" className="schedule-move-status">
      {checking && <p className="field-hint">Проверяем занятость…</p>}
      {(overlaps || past || rows === null) && <Banner tone="warn">
        {past && <p>Дата уже прошла.</p>}
        {overlaps && <p>В это время уже есть запись. Перенести можно и так.</p>}
        {rows === null && <p>Не удалось проверить, свободно ли это время. Перенести можно и так.</p>}
      </Banner>}
    </div>
  </MutationForm>;
}
