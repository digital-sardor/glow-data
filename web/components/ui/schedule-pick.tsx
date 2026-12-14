"use client";

import { choiceKeys } from "./choice-keys";

import { useState } from "react";
import { Icon } from ".";
import "./v9.css";

/* UI kit v9 · выбор рабочих дней и выбор слота. Значения уходят в форму скрытыми полями. */

export type WorkdayValue = { weekday: number; from: string; to: string };
const NAMES = ["Понедельник", "Вторник", "Среда", "Четверг", "Пятница", "Суббота", "Воскресенье"];
const SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

/** Рабочие дни: семь кнопок-дней, у включённого — свои часы. Готовые наборы «пн, ср, пт» и «вт, чт, сб» одним касанием.
    В форму: `${name}` = JSON массива { weekday 0..6 (пн..вс), from, to }. */
export function WorkdayPicker({ name, defaultValue, presets = true, onChange }: {
  name: string; defaultValue: WorkdayValue[]; presets?: boolean; onChange?: (value: WorkdayValue[]) => void;
}) {
  const [days, setDays] = useState<WorkdayValue[]>(defaultValue);
  const fallback = days[0] ?? { from: "10:00", to: "19:00" };
  const update = (next: WorkdayValue[]) => { const sorted = [...next].sort((a, b) => a.weekday - b.weekday); setDays(sorted); onChange?.(sorted); };
  const toggle = (weekday: number) => update(days.some(day => day.weekday === weekday)
    ? days.filter(day => day.weekday !== weekday)
    : [...days, { weekday, from: fallback.from, to: fallback.to }]);
  const setHours = (weekday: number, key: "from" | "to", value: string) => update(days.map(day => day.weekday === weekday ? { ...day, [key]: value } : day));
  const apply = (set: number[]) => update(set.map(weekday => days.find(day => day.weekday === weekday) ?? { weekday, from: fallback.from, to: fallback.to }));
  const same = (set: number[]) => days.length === set.length && set.every(weekday => days.some(day => day.weekday === weekday));
  const sets: [string, number[]][] = [["Пн, ср, пт", [0, 2, 4]], ["Вт, чт, сб", [1, 3, 5]], ["Пн–пт", [0, 1, 2, 3, 4]], ["Пн–сб", [0, 1, 2, 3, 4, 5]]];
  return <div className="wdp">
    <input type="hidden" name={name} value={JSON.stringify(days)} />
    {presets && <div className="chips" role="group" aria-label="Готовые наборы">
      {sets.map(([label, set]) => <button key={label} type="button" className="chip" aria-pressed={same(set)} onClick={() => apply(set)}>{label}</button>)}
    </div>}
    <div className="wdp-days" role="group" aria-label="Рабочие дни">
      {SHORT.map((label, weekday) => {
        const on = days.some(day => day.weekday === weekday);
        return <button key={label} type="button" className="wdp-day" aria-pressed={on} aria-label={NAMES[weekday]} onClick={() => toggle(weekday)}>
          <span>{label}</span>{on ? <Icon name="check" /> : <span aria-hidden="true" className="wdp-off" />}
        </button>;
      })}
    </div>
    {days.length > 0 ? <ul className="wdp-hours">
      {days.map(day => <li key={day.weekday}>
        <span className="wdp-hours-name">{NAMES[day.weekday]}</span>
        <label className="wdp-time"><span className="visually-hidden">{NAMES[day.weekday]}, начало</span>
          <input type="time" step={900} value={day.from} onChange={event => setHours(day.weekday, "from", event.target.value)} /></label>
        <span className="wdp-dash" aria-hidden="true">–</span>
        <label className="wdp-time"><span className="visually-hidden">{NAMES[day.weekday]}, конец</span>
          <input type="time" step={900} value={day.to} onChange={event => setHours(day.weekday, "to", event.target.value)} /></label>
      </li>)}
    </ul> : <p className="wdp-none">Отметьте хотя бы один рабочий день — по нему считаются свободные окна и цена рабочего дня.</p>}
  </div>;
}

export type SlotDay = { date: string; label: string; slots: { time: string; note?: string }[] };

/** Выбор слота: дни строкой, время — чипами. Нет окон в день — день тише и не нажимается. */
export function SlotPicker({ name, days, defaultValue }: { name: string; days: SlotDay[]; defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [day, setDay] = useState(() => days.find(item => defaultValue?.startsWith(item.date))?.date ?? days.find(item => item.slots.length)?.date ?? days[0]?.date);
  const current = days.find(item => item.date === day);
  return <div className="slp">
    <input type="hidden" name={name} value={value} />
    <div className="slp-days" role="tablist" onKeyDown={choiceKeys} aria-label="День">
      {days.map(item => <button key={item.date} type="button" role="tab" className="slp-day" aria-selected={item.date === day} disabled={!item.slots.length}
        tabIndex={day === item.date ? 0 : -1} onClick={() => { if (day !== item.date) { setValue(""); setDay(item.date); } }}>
        <b>{item.label}</b><small>{item.slots.length ? `${item.slots.length} ${item.slots.length === 1 ? "окно" : item.slots.length < 5 ? "окна" : "окон"}` : "нет окон"}</small>
      </button>)}
    </div>
    <div className="slp-times" role="radiogroup" onKeyDown={choiceKeys} aria-label={current ? `Время, ${current.label}` : "Время"}>
      {current?.slots.map((slot, index) => {
        const key = `${current.date}T${slot.time}`;
        return <button key={key} type="button" role="radio" tabIndex={value === key || (!value && !index) ? 0 : -1} aria-checked={value === key} className="slp-time" onClick={() => setValue(key)}>
          <b>{slot.time}</b>{slot.note && <small>{slot.note}</small>}
        </button>;
      })}
    </div>
  </div>;
}
