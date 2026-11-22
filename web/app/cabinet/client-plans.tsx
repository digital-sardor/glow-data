import Link from "next/link";
import { Field, Input, Row, Section, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { editableSteps, planLabels, stepLabels, type Plan, type PlanStep } from "../../lib/plans";
import { money, windowText } from "../../lib/practice";
import { bookPlanStep, createPlan, setPlanStatus, setPlanStep } from "./plan-actions";

function StepFields({ step }: { step?: PlanStep }) {
  return <>
    {!step && <Input label="Услуга шага" name="service" maxLength={160} required />}
    <Row>
      <Input label="Окно с" name="from" type="date" defaultValue={step?.from ?? ""} />
      <Input label="Окно по" name="to" type="date" defaultValue={step?.to ?? ""} />
    </Row>
    <Input label="Цена-ориентир, сум" name="estimate" type="number" min={0} defaultValue={step?.estimate ?? ""} />
    <Field label="Статус шага"><select name="status" defaultValue={step?.status ?? "proposed"}>
      {editableSteps.map(value => <option key={value} value={value}>{stepLabels[value]}</option>)}
    </select></Field>
  </>;
}

export function ClientPlans({ clientId, plans, clock }: {
  clientId: string; plans: Plan[]; clock: { day: string; time: string };
}) {
  return <Section title="План процедур" id="plans">
    {!plans.length && <p>Плана пока нет.</p>}
    {plans.map(plan => <article key={plan.id}><Stack>
      <h3>{plan.name} · {planLabels[plan.status]}</h3>
      {plan.steps.length > 0 && <ol>{plan.steps.map(step => <li key={step.id} value={step.position}>
        <Stack>
          <p><strong>{step.service}</strong> · {stepLabels[step.status]} · {windowText(step.from, step.to)}
            {step.estimate !== null && ` · ${money(step.estimate)}`}</p>
          {step.appointment && <Link href={`/cabinet/appointments/${step.appointment}`}>Открыть запись</Link>}
          {plan.status === "active" && step.status !== "done" && step.status !== "booked" && <details>
            <summary>Изменить шаг</summary>
            <MutationForm save={setPlanStep.bind(null, clientId, plan.id, step.id)} submit="Сохранить шаг">
              <StepFields step={step} />
            </MutationForm>
          </details>}
          {plan.status === "active" && !step.appointment && step.status !== "done" && step.status !== "declined" && <details>
            <summary>Назначить дату</summary>
            <MutationForm save={bookPlanStep.bind(null, clientId, step.id)} submit="Записать на процедуру">
              <Row>
                <Input label="Дата записи" type="date" name="day" defaultValue={step.from && step.from > clock.day ? step.from : clock.day} required />
                <Input label="Время записи" type="time" name="time" defaultValue={clock.time} required />
              </Row>
            </MutationForm>
          </details>}
        </Stack>
      </li>)}</ol>}
      {plan.status === "active" && <details>
        <summary>Добавить шаг плана</summary>
        <MutationForm save={setPlanStep.bind(null, clientId, plan.id, null)} submit="Добавить шаг"><StepFields /></MutationForm>
      </details>}
      <details><summary>Статус плана</summary>
        <MutationForm save={setPlanStatus.bind(null, clientId, plan.id)} submit="Сохранить статус">
          <Field label="Статус плана"><select name="status" defaultValue={plan.status}>
            {Object.entries(planLabels).map(([value, title]) => <option value={value} key={value}>{title}</option>)}
          </select></Field>
        </MutationForm>
      </details>
    </Stack></article>)}
    <details><summary>Создать план</summary>
      <MutationForm save={createPlan.bind(null, clientId)} submit="Добавить план">
        <Input label="Название плана" name="name" maxLength={160} required />
      </MutationForm>
    </details>
  </Section>;
}
