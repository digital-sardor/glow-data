import { randomUUID } from "node:crypto";
import { BookingDateFields } from "./booking-date-fields";
import { CoursePlanFields } from "../../features/schedule/course-plan-fields";
import { saveGroup } from "../../features/schedule/planning-actions";
import { plural } from "../../components/clients/format";
import type { ScheduleRules } from "../../features/schedule/time";
import Link from "next/link";
import { Disclosure, Empty, Field, Input, MoneyInput, Row, Section, Select, Tag } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { editableSteps, planLabels, stepLabels, type Plan, type PlanStep } from "../../lib/plans";
import { money, windowText } from "../../lib/practice";
import { bookPlanStep, createPlan, setPlanStatus, setPlanStep } from "./plan-actions";

const planTone = { active: "accent", completed: "good", stopped: "outline" } as const;

function StepFields({ step }: { step?: PlanStep }) {
  return <>
    {!step && <Input label="Услуга шага" name="service" maxLength={160} required />}
    <Row>
      <Input label="Окно с" name="from" type="date" defaultValue={step?.from ?? ""} />
      <Input label="Окно по" name="to" type="date" defaultValue={step?.to ?? ""} />
    </Row>
    <MoneyInput label="Цена-ориентир, сум" name="estimate" defaultValue={step?.estimate ?? ""} />
    <Field label="Статус шага"><Select name="status" defaultValue={step?.status ?? "proposed"}>
      {editableSteps.map(value => <option key={value} value={value}>{stepLabels[value]}</option>)}
    </Select></Field>
  </>;
}

export function ClientPlans({ clientId, plans, clock, rules, courseBooking = false }: {
  clientId: string; plans: Plan[]; rules: ScheduleRules | null; clock: { day: string; time: string };
  /** Pro «Запись курса»: незаписанные шаги активного плана — одной строкой «Записать весь курс». */
  courseBooking?: boolean;
}) {
  const create = <Disclosure summary="Создать план" icon="course">
      <MutationForm save={createPlan.bind(null, clientId)} submit="Добавить план" variant="primary">
        <Input label="Название плана" name="name" maxLength={160} required placeholder="Например, курс RF" />
      </MutationForm>
    </Disclosure>;
  return <Section title="План процедур" id="plans" icon="plan" count={plans.length || undefined}
    description="Окна примерные: точная дата появляется, когда клиент записан.">
    {!plans.length && <Empty icon="plan" title="Плана пока нет." action={create}>Создайте план курса — шаги появятся на ленте с примерными окнами.</Empty>}
    {plans.map(plan => {
      const done = plan.steps.filter(step => step.status === "done").length;
      const open = plan.steps.filter(step => ["proposed", "agreed", "postponed"].includes(step.status));
      const windows = open.map(step => step.from).filter((day): day is string => Boolean(day));
      const every = windows.length >= 2 ? Math.max(1, Math.round((Date.parse(windows[1]) - Date.parse(windows[0])) / 86400000)) : 14;
      const startDay = windows[0] && windows[0] > clock.day ? windows[0] : clock.day;
      return <article key={plan.id} className="stack">
        <div className="spread">
          <h3>{plan.name} · {planLabels[plan.status]}</h3>
          <Tag tone={planTone[plan.status]}>{done} из {plan.steps.length}</Tag>
        </div>
        {plan.steps.length > 0 && <div className="plan-rail" aria-hidden="true">{plan.steps.map(step => <i key={step.id} data-status={step.status === "done" ? "done" : undefined} />)}</div>}
        {plan.steps.length > 0 && <ol className="steps">{plan.steps.map(step => <li key={step.id} value={step.position} className="step" data-status={step.status}>
          <span className="step-n" aria-hidden="true">{step.position}</span>
          <div className="step-body">
            <p className="step-title">{step.service} · {stepLabels[step.status]}</p>
            <p className="step-meta">
              <Tag tone={step.from ? "outline" : "neutral"} icon="window">{windowText(step.from, step.to)}</Tag>
              {step.estimate !== null && <span>{money(step.estimate)}</span>}
              {step.appointment && <Link prefetch={false} className="link-quiet" href={`/cabinet/appointments/${step.appointment}`}>Открыть запись</Link>}
            </p>
          </div>
          {plan.status === "active" && step.status !== "done" && <div className="disclosures">
            {step.status !== "booked" && <Disclosure summary="Изменить шаг" icon="edit" quiet>
              <MutationForm save={setPlanStep.bind(null, clientId, plan.id, step.id)} submit="Сохранить шаг">
                <StepFields step={step} />
              </MutationForm>
            </Disclosure>}
            {!step.appointment && step.status !== "declined" && <Disclosure summary="Назначить дату" icon="today" quiet>
              <MutationForm save={bookPlanStep.bind(null, clientId, step.id)} submit="Записать на процедуру" variant="primary">
                <BookingDateFields date={step.from && step.from > clock.day ? step.from : clock.day} start={clock.time}
                  rules={rules} minutes={step.minutes ?? undefined} />
              </MutationForm>
            </Disclosure>}
          </div>}
        </li>)}</ol>}
        <div className="disclosures">
          {courseBooking && plan.status === "active" && open.length >= 2 && <Disclosure summary={`Записать весь курс · ${open.length} ${plural(open.length, "процедура", "процедуры", "процедур")}`} icon="today">
            <MutationForm save={saveGroup.bind(null, clientId)} submit="Записать курс" variant="primary" done="Приёмы записаны">
              <input type="hidden" name="requestKey" value={randomUUID()} />
              <CoursePlanFields planId={plan.id} steps={open.length} date={startDay} every={every} />
            </MutationForm>
          </Disclosure>}
          {plan.status === "active" && <Disclosure summary="Добавить шаг плана" icon="plus">
            <MutationForm save={setPlanStep.bind(null, clientId, plan.id, null)} submit="Добавить шаг"><StepFields /></MutationForm>
          </Disclosure>}
          <Disclosure summary="Статус плана" icon="settings">
            <MutationForm save={setPlanStatus.bind(null, clientId, plan.id)} submit="Сохранить статус">
              <Field label="Статус плана"><Select name="status" defaultValue={plan.status}>
                {Object.entries(planLabels).map(([value, title]) => <option value={value} key={value}>{title}</option>)}
              </Select></Field>
            </MutationForm>
          </Disclosure>
        </div>
      </article>;
    })}
    {plans.length > 0 && create}
  </Section>;
}
