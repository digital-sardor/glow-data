"use client";

import { useId, useState } from "react";
import { Icon } from ".";
import "./v9.css";

/* UI kit v9 · дробный ввод расхода (D-046). Количество — целое число тысячных долей единицы:
   0,3 мл = 300, 1 шприц = 1000, 20 ед. = 20000. Экран показывает дробь с запятой, в форму уходит целое. */

export const formatMilli = (milli: number) => {
  const whole = Math.trunc(milli / 1000), rest = Math.abs(milli % 1000);
  if (!rest) return whole.toLocaleString("ru-RU");
  return `${whole.toLocaleString("ru-RU")},${String(rest).padStart(3, "0").replace(/0+$/, "")}`;
};
const parseMilli = (text: string) => {
  const clean = text.replace(/\s/g, "").replace(",", ".");
  if (!/^\d*(\.\d{0,3})?$/.test(clean) || clean === "" || clean === ".") return null;
  return Math.round(Number(clean) * 1000);
};

/** Шаговый ввод количества с дробными чипами. `norm` — норма из паспорта услуги: перерасход подсвечивается словом. */
export function QtyInput({ name, label, unit, defaultValue = 1000, step = 100, chips = [100, 200, 300, 500, 1000], max, norm, left }: {
  name: string; label: string;
  /** «мл», «ед.», «шприц» */ unit: string;
  defaultValue?: number; step?: number; chips?: number[];
  /** Остаток в партии — больше списать нельзя. */ max?: number;
  norm?: number;
  /** Подпись остатка: «в партии B осталось 4 шприца». */ left?: string;
}) {
  const id = useId();
  const [value, setValue] = useState(defaultValue);
  const [draft, setDraft] = useState<string | null>(null);
  const clamp = (next: number) => Math.max(0, max === undefined ? next : Math.min(max, next));
  const set = (next: number) => { setValue(clamp(next)); setDraft(null); };
  const over = norm !== undefined && value > norm;
  const shown = draft ?? formatMilli(value);
  return <div className="qty" data-over={over ? "" : undefined}>
    <input type="hidden" name={name} value={value} />
    <div className="qty-head">
      <label htmlFor={id} className="qty-label">{label}</label>
      {norm !== undefined && <span className="qty-norm">норма {formatMilli(norm)} {unit}</span>}
    </div>
    <div className="qty-main">
      <button type="button" className="qty-step" aria-label={`Меньше на ${formatMilli(step)}`} disabled={value <= 0} onClick={() => set(value - step)}><Icon name="minus" /></button>
      <span className="qty-value">
        <input id={id} inputMode="decimal" autoComplete="off" value={shown} aria-describedby={`${id}-note`}
          onChange={event => { setDraft(event.target.value); const parsed = parseMilli(event.target.value); if (parsed !== null) setValue(clamp(parsed)); }}
          onBlur={() => setDraft(null)} />
        <span className="qty-unit">{unit}</span>
      </span>
      <button type="button" className="qty-step" aria-label={`Больше на ${formatMilli(step)}`} disabled={max !== undefined && value >= max} onClick={() => set(value + step)}><Icon name="plus" /></button>
    </div>
    <div className="qty-chips" role="group" aria-label="Быстрый выбор">
      {chips.map(chip => <button key={chip} type="button" className="chip" aria-pressed={value === chip} disabled={max !== undefined && chip > max} onClick={() => set(chip)}>{formatMilli(chip)}</button>)}
    </div>
    <p className="qty-note" id={`${id}-note`} aria-live="polite">
      {over ? <><Icon name="warn" />Больше нормы на {formatMilli(value - norm!)} {unit}</> : left}
    </p>
  </div>;
}
