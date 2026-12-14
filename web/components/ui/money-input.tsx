"use client";

import { useId, useLayoutEffect, useRef, useState, type ChangeEvent, type InputHTMLAttributes, type ReactNode } from "react";

// Число проверяется целиком до форматирования, без усечения лишних цифр.
const digitsOf = (value: unknown) => String(value ?? "").replace(/\D/g, "").replace(/^0+(?=\d)/, "");
/** Потолок одной операции (D-027) — тот же, что проверяет сервер (`whole` в lib/practice.ts). */
export const MONEY_MAX = 1_000_000_000;
/** Почему набранное нельзя принять как сумму: минус, дробная часть или посторонние знаки. Точка и запятая перед тремя цифрами — разряды («1.000»). */
function badReason(raw: string): "sign" | "fraction" | "chars" | "max" | null {
  if (!raw.trim()) return null;
  if (/^\s*[-\u2212\u2013\u2014]/.test(raw)) return "sign";
  const text = raw.replace(/[\s\u00a0\u202f]/g, "").replace(/сум$/i, "");
  if (!text || /[^\d.,]/.test(text)) return "chars";
  if (!/^\d+$/.test(text) && !/^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/.test(text)) return "fraction";
  return Number(digitsOf(text)) > MONEY_MAX ? "max" : null;
}
const group = (digits: string) => digits.replace(/\B(?=(\d{3})+(?!\d))/g, " ");

/** Денежное поле: число с разрядами справа, «сум» внутри поля. На сервер уходит чистое целое число без пробелов. */
export function MoneyInput({ label, hint, name, value, defaultValue, onChange, id: givenId, ...props }:
  Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label: string; hint?: ReactNode }) {
  const generatedId = useId();
  const id = givenId ?? generatedId;
  const controlled = value !== undefined;
  const [own, setOwn] = useState(() => String(defaultValue ?? ""));
  // Черновик с минусом остаётся в поле как набран (иначе «-1700» по клавишам превратился бы в 1700), сумма — пустая.
  const [draft, setDraft] = useState<string | null>(null);
  const current = String(controlled ? value ?? "" : own);
  const invalid = draft !== null && !current ? draft : badReason(current) ? current : null;
  const digits = invalid === null ? digitsOf(current) : "";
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
    const invalid = badReason(raw);
    if (invalid) caret.current = null;
    setDraft(invalid ? raw : null);
    const next = invalid ? "" : digitsOf(raw);
    if (!controlled) setOwn(next);
    onChange?.({ ...event, target: { ...event.target, value: next }, currentTarget: { ...event.currentTarget, value: next } } as ChangeEvent<HTMLInputElement>);
  }

  const reason = invalid !== null ? badReason(invalid) : null;
  const tooBig = reason === "max";
  const negative = reason !== null && !tooBig;
  const described = [props["aria-describedby"], hint ? id + "-hint" : "", tooBig ? id + "-max" : "", negative ? id + "-sign" : ""].filter(Boolean).join(" ") || undefined;
  return <div className="field ui-field field-money">
    <label htmlFor={id}>{label}</label>
    {/* «сум» стоит внутри рамки поля и не сползает к подсказке или ошибке под ним (находка T2-03). */}
    <div className="money-box">
      <input ref={input} id={id} type="text" inputMode="numeric" autoComplete="off" enterKeyHint="next" {...props}
        min={undefined} max={undefined} step={undefined} value={invalid ?? group(digits)} onChange={change}
        aria-invalid={!!reason || props["aria-invalid"]}
        pattern={reason ? "(?!)" : undefined}
        title={tooBig ? "Не больше 1 000 000 000 сум" : negative ? "Введите целое число сум без знака и дробной части" : props.title}
        aria-describedby={described} />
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
