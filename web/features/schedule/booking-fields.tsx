"use client";

import { useState } from "react";
import { Icon, Input } from "../../components/ui";
import { bookingWarning, defaultDuration, endTime, type ScheduleRules } from "./time";

export function ScheduleBookingFields({ rules, day, time, defaultMinutes = defaultDuration, initialMinutes, onDuration }: {
  rules: ScheduleRules; day: string; time: string; defaultMinutes?: number; initialMinutes?: number; onDuration?: (value: string) => void;
}) {
  const [value, setValue] = useState(initialMinutes?.toString() ?? "");
  const [custom, setCustom] = useState(!!initialMinutes && ![30, 45, 60, 90].includes(initialMinutes));
  function choose(value: string) { setValue(value); onDuration?.(value); }
  const parsed = Number(value);
  const minutes = value && parsed > 0 && parsed <= 1440 ? parsed : defaultMinutes;
  const hasTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const options=[30,45,60,90];
  if(onDuration && !options.includes(defaultMinutes) && defaultMinutes>=1 && defaultMinutes<=1440){
    options.push(defaultMinutes);
    options.sort((a,b)=>a-b);
  }
  const warning = hasTime && /^\d{4}-\d{2}-\d{2}$/.test(day) ? bookingWarning(day, time, minutes, rules) : "";
  return <>
    {onDuration && <div className="booking-duration" role="group" aria-label="Длительность приёма">
      <span>Длительность, мин{!custom && hasTime && <span className="field-hint" aria-live="polite">До {endTime(time, minutes)}</span>}</span>
      <div className="chips" data-extended={options.length>4 || undefined}>{options.map(option => <button key={option} type="button" className="chip"
        aria-pressed={!custom && minutes === option} onClick={() => { setCustom(false); choose(String(option)); }}>{option}</button>)}
        <button type="button" className="chip" aria-pressed={custom} onClick={() => setCustom(true)}>Своя</button>
      </div>
    </div>}
    {onDuration && !custom ? <input type="hidden" name="durationMinutes" value={value} /> :
    <Input label="Длительность, мин" name="durationMinutes" type="number" min={1} max={1440} step={1}
      value={value} placeholder={String(defaultMinutes)} onChange={event => choose(event.target.value)}
      hint={hasTime ? `До ${endTime(time, minutes)}` : undefined} />}
    {warning && <p className="field-hint field-warn" role="status"><Icon name="info" />{warning}</p>}
  </>;
}
