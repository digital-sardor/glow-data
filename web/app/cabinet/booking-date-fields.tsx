"use client";

import { useState } from "react";
import { Input, Row } from "../../components/ui";
import { ScheduleBookingFields } from "../../features/schedule/booking-fields";
import type { ScheduleRules } from "../../features/schedule/time";

export function BookingDateFields({ date, start, rules, minutes, moving = false }: {
  date: string; start: string; rules: ScheduleRules | null; minutes?: number; moving?: boolean;
}) {
  const [day, setDay] = useState(date);
  const [time, setTime] = useState(start);
  return <>
    <Row>
      <Input type="date" label={moving ? "Новая дата" : "Дата записи"} name="day" value={day}
        onChange={event => setDay(event.target.value)} required />
      <Input type="time" label={moving ? "Новое время" : "Время записи"} name="time" value={time}
        onChange={event => setTime(event.target.value)} required />
    </Row>
    {rules && <ScheduleBookingFields rules={rules} day={day} time={time} defaultMinutes={minutes}
      initialMinutes={moving ? minutes : undefined} />}
  </>;
}
