"use client";

import { useState } from "react";
import { Icon, Input } from "../../components/ui";
import { bookingWarning, defaultDuration, endTime, type ScheduleRules } from "./time";

export function ScheduleBookingFields({ rules, day, time, defaultMinutes = defaultDuration, initialMinutes }: {
  rules: ScheduleRules; day: string; time: string; defaultMinutes?: number; initialMinutes?: number;
}) {
  const [value, setValue] = useState(initialMinutes?.toString() ?? "");
  const parsed = Number(value);
  const minutes = value && parsed > 0 && parsed <= 1440 ? parsed : defaultMinutes;
  const hasTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const warning = hasTime && /^\d{4}-\d{2}-\d{2}$/.test(day) ? bookingWarning(day, time, minutes, rules) : "";
  return <>
    <Input label="Длительность, мин" name="durationMinutes" type="number" min={1} max={1440} step={1}
      value={value} placeholder={String(defaultMinutes)} onChange={event => setValue(event.target.value)}
      hint={hasTime ? `До ${endTime(time, minutes)}` : undefined} />
    {warning && <p className="field-hint field-warn" role="status"><Icon name="info" />{warning}</p>}
  </>;
}
