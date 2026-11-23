"use client";

import { useState } from "react";
import { Field, Input, Row, Select } from "../../components/ui";

type Option = { id: string; name: string };

export function CourseFields({ plans, services, date }: { plans: Option[]; services: Option[]; date: string }) {
  const [kind, setKind] = useState(plans.length ? "plan" : "service");
  return <>
    {plans.length > 0 && services.length > 0 ? <Field label="Что записать"><Select name="bookingKind" value={kind} onChange={event => setKind(event.target.value)}>
      <option value="plan">Незаписанные шаги плана</option>
      <option value="service">Услугу несколько раз</option>
    </Select></Field> : <input type="hidden" name="bookingKind" value={kind} />}
    {kind === "plan" ? <Field label="План"><Select name="planId">
      {plans.map(plan => <option key={plan.id} value={plan.id}>{plan.name}</option>)}
    </Select></Field> : <>
      <Field label="Услуга"><Select name="serviceId">
        {services.map(service => <option key={service.id} value={service.id}>{service.name}</option>)}
      </Select></Field>
      <Input label="Число процедур" name="count" type="number" min={1} max={12} required />
    </>}
    <Row>
      <Input label="Первая дата" type="date" name="first" defaultValue={date} min={date} required />
      <Input label="Время всех приёмов" type="time" name="time" required />
    </Row>
    <Row>
      <Input label="Интервал, дней" type="number" name="every" min={1} max={365} required />
      <Input label="Длительность, мин" type="number" name="durationMinutes" min={1} max={1440} placeholder="По услуге" />
    </Row>
  </>;
}
