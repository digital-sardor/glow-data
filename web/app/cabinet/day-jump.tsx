"use client";

import { useRef } from "react";
import { Input } from "../../components/ui";
import { russianValidity } from "../../components/ui/validity";

/* Переход к дню: выбор в календаре сразу открывает день, кнопка «Показать» не нужна.
   Пока год печатается по цифре (0002, 0020…), форма не уходит. */
export function DayJump({ day }: { day: string }) {
  const form = useRef<HTMLFormElement>(null);
  return <form ref={form} action="/cabinet" method="get" className="day-jump" {...russianValidity}>
    <Input label="День расписания" type="date" name="day" defaultValue={day} required
      onChange={event => {
        const year = Number(event.target.value.slice(0, 4));
        if (event.target.value !== day && year >= 2000 && year <= 2100) form.current?.requestSubmit();
      }} />
    <button type="submit" className="visually-hidden" tabIndex={-1}>Показать день</button>
  </form>;
}
