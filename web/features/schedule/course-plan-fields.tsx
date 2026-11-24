"use client";

import { useState } from "react";
import { Input, Row } from "../../components/ui";
import { dateText } from "../../lib/dates";
import { addDays } from "./time";

/** «Записать весь курс» в плане клиентки: первая дата, время и интервал — и сразу видно, на какие даты встанут приёмы.
    Окончательная проверка окон — на сервере (bookGroup): занятый день вернёт понятную ошибку. */
export function CoursePlanFields({ planId, steps, date, every: initialEvery }: { planId: string; steps: number; date: string; every: number }) {
  const [first, setFirst] = useState(date);
  const [every, setEvery] = useState(String(initialEvery));
  const step = Number(every);
  const valid = /^\d{4}-\d{2}-\d{2}$/.test(first) && Number.isInteger(step) && step >= 1 && step <= 365;
  const dates = valid ? Array.from({ length: steps }, (_, index) => addDays(first, index * step)) : [];
  return <>
    <input type="hidden" name="bookingKind" value="plan" />
    <input type="hidden" name="planId" value={planId} />
    <Row>
      <Input label="Первая дата" type="date" name="first" value={first} min={date} onChange={event => setFirst(event.target.value)} required />
      <Input label="Время всех приёмов" type="time" name="time" required />
    </Row>
    <Input label="Интервал, дней" type="number" name="every" min={1} max={365} value={every} onChange={event => setEvery(event.target.value)} required />
    {dates.length > 0 && <p className="field-hint course-dates" role="status">Даты: {dates.map(dateText).join(", ")}</p>}
  </>;
}
