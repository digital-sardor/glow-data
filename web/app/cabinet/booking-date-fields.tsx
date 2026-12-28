"use client";

import { useState } from "react";
import { Banner, Input, Row } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { ScheduleBookingFields } from "../../features/schedule/booking-fields";
import { DayChoices, useAvailability } from "./booking-availability";
import { GapChips } from "../../features/schedule/gap-chips";
import { reschedule } from "./actions";
import { hasBookingConflict, type AppointmentTime, type ScheduleRules } from "../../features/schedule/time";

export function BookingDateFields({ date, start, rules, minutes, move }: {
  date: string; start: string; rules: ScheduleRules | null; minutes?: number; move?: { id: string; revision: number; today: string; now: string; busy: (AppointmentTime & { id: string })[] };
}) {
  const [day, setDay] = useState(date);
  const [time, setTime] = useState(start);
  const [duration, setDuration] = useState(minutes ?? 60);
  const moving = Boolean(move);
  const { rows, checking, refresh } = useAvailability(day, date, move?.busy);
  function changeDay(next: string) {
    if (day === next) return;
    setDay(next);
    refresh();
  }
  const overlaps = move && rows && day && time && duration >= 1 && duration <= 1440 &&
    hasBookingConflict(day, time, duration, rows, move.id);
  const fields = <>
    <Row>
      <Input type="date" label={moving ? "Новая дата" : "Дата записи"} name="day" value={day}
        onChange={event => changeDay(event.target.value)} required />
      <Input type="time" label={moving ? "Новое время" : "Время записи"} name="time" value={time}
        onChange={event => setTime(event.target.value)} required />
    </Row>
    {move && <DayChoices today={move.today} value={day} onPick={changeDay} />}
    {move && rows && Number.isInteger(duration) && duration > 0 && duration <= 1440 &&
      <GapChips day={day} rules={rules} busy={rows.filter(row => row.id !== move.id)}
        minutes={duration} today={move.today} now={move.now} value={time} onPick={setTime} />}
    {rules && <div onChange={event => {
      const input = event.target;
      if (input instanceof HTMLInputElement && input.name === "durationMinutes") setDuration(Number(input.value) || minutes || 60);
    }}><ScheduleBookingFields rules={rules} day={day} time={time} defaultMinutes={minutes}
      initialMinutes={moving ? minutes : undefined} /></div>}
  </>;
  if (!move) return fields;
  const past = day.length === 10 && day < move.today;
  return <MutationForm save={reschedule.bind(null, move.id, move.revision, date, start)} submit="Перенести" disabled={checking}>
    {fields}
    <div role="status" aria-live="polite" aria-atomic="true" className="schedule-move-status">
      {checking && <p className="field-hint">Проверяем занятость…</p>}
      {(overlaps || past || rows === null) && <Banner tone="warn">
        {past && <p>Дата уже прошла.</p>}
        {overlaps && <p>В это время уже есть запись. Перенести можно и так.</p>}
        {rows === null && <p>Не удалось проверить, свободно ли это время. Перенести можно и так. <button type="button" className="link-btn" onClick={refresh}>Проверить ещё раз</button></p>}
      </Banner>}
    </div>
  </MutationForm>;
}
