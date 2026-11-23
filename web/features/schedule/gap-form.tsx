"use client";

import { useActionState, useState, type FormEvent } from "react";
import { Input, Notice, Row } from "../../components/ui";
import { russianValidity } from "../../components/ui/validity";
import { SlotPicker } from "../../components/ui/schedule-pick";
import { dateShort } from "../../lib/dates";
import { searchGaps, type GapResult } from "./gap-actions";
import { defaultDuration } from "./time";
import { quickLink } from "./slot-link";

function ChooseGap({ result }: { result: GapResult }) {
  const [error, setError] = useState("");
  function choose(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const selection = String(new FormData(event.currentTarget).get("gapChoice") ?? "");
    if (!selection) { setError("Выберите время."); return; }
    const [day, time] = selection.split("T");
    window.location.assign(quickLink(day, time, result.minutes));
  }
  return <form className="ui-stack" aria-label={`Окна по ${result.minutes} мин`} onSubmit={choose}>
    <SlotPicker name="gapChoice" days={result.days.map(item => ({
      date: item.date, label: dateShort(item.date), slots: item.slots,
    }))} />
    {error && <Notice error>{error}</Notice>}
    <div><button className="btn" type="submit">Записать в это окно</button></div>
  </form>;
}

export function GapForm({ date, initial }: { date: string; initial: GapResult }) {
  const [result, action, pending] = useActionState(searchGaps, initial);
  return <div className="ui-stack">
    <form action={action} className="ui-stack" {...russianValidity}>
      <Row>
        <Input label="Искать с даты" type="date" name="gapFrom" defaultValue={date} required />
        <Input label="Длительность, мин" type="number" name="gapMinutes" defaultValue={defaultDuration} min={1} max={720} required />
      </Row>
      <div><button className="btn" type="submit" disabled={pending}>{pending ? "Ищем окна…" : "Подобрать окна"}</button></div>
    </form>
    {result.error ? <Notice error>{result.error}</Notice> : result.days.length
      ? <ChooseGap key={JSON.stringify(result)} result={result} />
      : <p className="small muted" role="status">На ближайшие семь дней нет подходящих окон. Можно выбрать другую дату или длительность.</p>}
  </div>;
}
