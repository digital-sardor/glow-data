"use client";

import { useId, useLayoutEffect, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type ReactNode } from "react";

// Дробная часть («1500,50», «1,5») отбрасывается целиком: суммы — целые сумы. Точки и пробелы разрядов просто убираются.
const digitsOf = (value: unknown) => String(value ?? "").replace(/[.,]\d{1,2}$/, "").replace(/\D/g, "").replace(/^0+(?=\d)/, "").slice(0, 10);
/** Потолок одной операции (D-027) — тот же, что проверяет сервер (`whole` в lib/practice.ts). */
export const MONEY_MAX = 1_000_000_000;
/** Почему набранное нельзя принять как сумму: минус, дробная часть или посторонние знаки. Точка и запятая перед тремя цифрами — разряды («1.000»). */
function badReason(raw: string): "sign" | "fraction" | "chars" | null {
  if (/^\s*[-\u2212\u2013\u2014]/.test(raw)) return "sign";
  const text = raw.replace(/[\s\u00a0\u202f]/g, "").replace(/сум$/i, "");
  if (/[^\d.,]/.test(text)) return "chars";
  if (/[.,](\d{0,2}|\d{4,})$/.test(text) || /[.,]\d{1,2}[.,]/.test(text)) return "fraction";
  return null;
}
const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** Денежное поле: число с разрядами справа, «сум» внутри поля. На сервер уходит чистое целое число без пробелов. */
export function MoneyInput({ label, hint, name, value, defaultValue, onChange, id: givenId, ...props }:
  Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; hint?: ReactNode }) {
  const generatedId = useId();
  const id = givenId ?? generatedId;
  const controlled = value !== undefined;
  const [own, setOwn] = useState(() => digitsOf(defaultValue));
  const [tooBig, setTooBig] = useState(false);
  // Черновик с минусом остаётся в поле как набран (иначе «-1700» по клавишам превратился бы в 1700), сумма — пустая.
  const [draft, setDraft] = useState<string | null>(null);
  const digits = controlled ? digitsOf(value) : own;
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);

  useLayoutEffect(() => {
    // Курсор остаётся после того же числа цифр, что и до форматирования.
    const node = input.current;
    if (!node || caret.current === null || document.activeElement !== node) return;
    let seen = 0, position = 0;
    while (position < node.value.length && seen < caret.current) { if (/\d/.test(node.value[position])) seen++; position++; }
    node.setSelectionRange(position, position);
    caret.current = null;
  });

  function change(event: ChangeEvent<HTMLInputElement>) {
    const raw = event.target.value;
    caret.current = digitsOf(raw.slice(0, event.target.selectionStart ?? raw.length)).length;
    // Минус (дефис, знак «−», тире) в начале — не расход и не оплата: поле очищается, под ним — почему (находка T).
    // Копейки («1 000,50», «1,5», только что набранная запятая) и буквы («1e5») тоже не превращаются в другое число:
    // раньше запятая молча исчезала и «1 000,50» становилось 100 050 сум (находка F, ломатель). Поле держит набранное, сумма пустая.
    if (badReason(raw)) {
      setDraft(raw); setTooBig(false); caret.current = null;
      if (!controlled) setOwn("");
      onChange?.({ ...event, target: { ...event.target, value: "" }, currentTarget: { ...event.currentTarget, value: "" } } as ChangeEvent<HTMLInputElement>);
      return;
    }
    setDraft(null);
    const next = digitsOf(raw);
    // Больше потолка поле не принимает: остаётся прежнее число, под полем — почему.
    if (Number(next) > MONEY_MAX) { setTooBig(true); event.target.value = group(digits); return; }
    setTooBig(false);
    if (!controlled) setOwn(next);
    onChange?.({ ...event, target: { ...event.target, value: next }, currentTarget: { ...event.currentTarget, value: next } } as ChangeEvent<HTMLInputElement>);
  }

  const reason = draft !== null ? badReason(draft) : null;
  const negative = reason !== null && !digits;
  const described = [props["aria-describedby"], hint ? id + "-hint" : "", tooBig ? id + "-max" : "", negative ? id + "-sign" : ""].filter(Boolean).join(" ") || undefined;
  return <div className="field ui-field field-money">
    <label htmlFor={id}>{label}</label>
    {/* «сум» стоит внутри рамки поля и не сползает к подсказке или ошибке под ним (находка T2-03). */}
    <div className="money-box">
      <input ref={input} id={id} type="text" inputMode="numeric" autoComplete="off" enterKeyHint="next" {...props}
        min={undefined} max={undefined} step={undefined} value={negative ? draft ?? "" : group(digits)} onChange={change}
        pattern={negative ? "[0-9 ]*" : undefined} title={negative ? "Сумма — целое число сум, без минуса и копеек" : props.title} aria-describedby={described}
        onKeyDown={event => { props.onKeyDown?.(event); if (tooBig && (event.key === "Backspace" || event.key === "Delete" || event.key === "Escape")) setTooBig(false); }}
        onBlur={event => { props.onBlur?.(event); setTooBig(false); }} />
      <span className="unit-in" aria-hidden="true">сум</span>
    </div>
    {name && <input type="hidden" name={name} value={digits} />}
    {hint && <p className="field-hint" id={id + "-hint"}>{hint}</p>}
    {negative && <p className="field-hint field-error" id={id + "-sign"} role="alert">{reason === "sign"
      ? "Сумма — положительное число, без минуса. Исправить прошлую запись можно обратной записью."
      : reason === "fraction" ? "Сумма — целое число сум, без копеек. Например: 1 000." : "В сумме — только цифры и пробелы."}</p>}
    {tooBig && <p className="field-hint field-error" id={id + "-max"} role="alert">Одна операция — не больше 1 000 000 000 сум. Проверьте, нет ли лишнего нуля.</p>}
  </div>;
}
