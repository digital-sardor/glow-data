"use client";

import { useState } from "react";
import { Field, Input, Row, Select } from "../../components/ui";
import { exceptionLabels, type ExceptionKind } from "./time";

export function ExceptionFields({ today }: { today: string }) {
  const [kind, setKind] = useState<ExceptionKind>("off");
  return <>
    <Field label="Тип исключения"><Select name="kind" value={kind} onChange={event => setKind(event.target.value as ExceptionKind)}>
      {Object.entries(exceptionLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
    </Select></Field>
    <Row>
      <Input label="С даты" name="from" type="date" defaultValue={today} required />
      <Input label="По дату" name="to" type="date" defaultValue={today} required />
    </Row>
    {kind === "hours" && <Row>
      <Input label="Начало работы" name="startsAt" type="time" required />
      <Input label="Конец работы" name="endsAt" type="time" required />
    </Row>}
  </>;
}
