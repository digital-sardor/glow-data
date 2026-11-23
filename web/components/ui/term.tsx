"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Floating } from "./pickers";

/* Словарь продукта: короткое объяснение слова при первом появлении на экране.
   Наведение или фокус показывают подсказку (ui-kit-spec «Простая подсказка», .tip), касание — до 6 с или до касания мимо. */
export const glossary = {
  batch: "Партия — одна поставка препарата: своя серия и срок годности. Списываем из конкретной партии, чтобы знать остаток и себестоимость.",
  window: "Окно — примерный срок следующей процедуры, например через 3–4 недели. Когда окно откроется, клиент появится в «Кому написать».",
  agreement: "Договорённость — о чём условились с клиентом дальше. В свой срок она появится на экране «Сегодня».",
  advance: "Аванс — деньги клиента, за которые услуги ещё не оказаны. Это обязательство перед клиентом, а не доход.",
} as const;

export function Term({ name, children }: { name: keyof typeof glossary; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const tip = useRef<HTMLElement | null>(null);
  const tipId = useId();
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!open) return;
    const away = (event: PointerEvent) => { if (!box.current?.contains(event.target as Node)) setOpen(false); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", escape); };
  }, [open]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const show = (delay: number) => { window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setOpen(true), delay); };
  const hide = () => { window.clearTimeout(timer.current); setOpen(false); };

  return <span ref={box} className="term">
    <button type="button" className="term-word" aria-describedby={open ? tipId : undefined} aria-expanded={open}
      onPointerEnter={event => event.pointerType === "mouse" && show(320)} onPointerLeave={event => event.pointerType === "mouse" && hide()}
      onFocus={() => show(0)} onBlur={hide}
      onClick={event => { event.preventDefault(); event.stopPropagation(); window.clearTimeout(timer.current); setOpen(true);
        timer.current = window.setTimeout(() => setOpen(false), 6000); }}>{children}</button>
    {open && <Floating anchor={box} pop={tip} className="tip term-tip" role="tooltip" id={tipId} prefer="up">{glossary[name]}</Floating>}
  </span>;
}
