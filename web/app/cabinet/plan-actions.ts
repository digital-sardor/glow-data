"use server";

import { addPlanStep, editableSteps, planLabels, type StepStatus } from "../../lib/plans";
import {
  dateWindow, dayField, field, InputError, mutate, serviceByName, timeField, whole, type FormState,
} from "../../lib/practice";

export async function createPlan(clientId: string, _: FormState, data: FormData) {
  return mutate(async sql => {
    const name = field(data, "name", 160, true);
    await sql`insert into glow.plans (client_id, name) values (${clientId}, ${name})`;
    return `/cabinet/clients/${clientId}#plans`;
  });
}

export async function setPlanStatus(clientId: string, planId: string, _: FormState, data: FormData) {
  return mutate(async sql => {
    const status = field(data, "status", 20, true);
    if (!Object.hasOwn(planLabels, status)) throw new InputError("Выберите статус плана.");
    const [updated] = await sql`update glow.plans set status = ${status}
      where id = ${planId} and client_id = ${clientId} returning id`;
    if (!updated) throw new InputError("План не найден.");
    return `/cabinet/clients/${clientId}#plans`;
  });
}

export async function setPlanStep(clientId: string, planId: string, stepId: string | null, _: FormState, data: FormData) {
  return mutate(async sql => {
    const rawStatus = field(data, "status", 20, true);
    const status = editableSteps.find(choice => choice === rawStatus);
    if (!status) throw new InputError("Выберите статус шага.");
    const { from, to } = dateWindow(data);
    const estimate = field(data, "estimate", 16) ? whole(data, "estimate") : null;
    const [plan] = await sql`select id from glow.plans where id = ${planId} and client_id = ${clientId} and status = 'active'`;
    if (!plan) throw new InputError("Выберите активный план.");

    if (stepId) {
      const [updated] = await sql`
        update glow.plan_steps set status = ${status}, window_from = ${from}, window_to = ${to}, estimate_sum = ${estimate}
        where id = ${stepId} and plan_id = ${planId} and status not in ('booked', 'done') returning id`;
      if (!updated) throw new InputError("Шаг больше нельзя изменить из этой формы.");
    } else {
      const serviceId = await serviceByName(sql, field(data, "service", 160, true));
      if (!serviceId) throw new InputError("Укажите услугу.");
      await addPlanStep(sql, planId, clientId, serviceId, from, to, estimate, status);
    }
    return `/cabinet/clients/${clientId}#plans`;
  });
}

export async function bookPlanStep(clientId: string, stepId: string, _: FormState, data: FormData) {
  return mutate(async sql => {
    const day = dayField(data, "day");
    const time = timeField(data, "time");
    const [step] = await sql<{ service_id: string; status: StepStatus; plan_status: string; appointment: string | null }[]>`
      select s.service_id, s.status, p.status as plan_status, a.id as appointment
      from glow.plan_steps s join glow.plans p on p.id = s.plan_id
      left join glow.appointments a on a.plan_step_id = s.id
      where s.id = ${stepId} and s.client_id = ${clientId}`;
    if (!step) throw new InputError("Шаг не найден.");
    if (step.appointment) return `/cabinet/appointments/${step.appointment}`;
    if (step.plan_status !== "active" || !["proposed", "agreed", "postponed"].includes(step.status)) {
      throw new InputError("Выберите доступный шаг активного плана.");
    }
    const [created] = await sql<{ id: string }[]>`
      insert into glow.appointments (client_id, service_id, plan_step_id, scheduled_on, scheduled_at)
      values (${clientId}, ${step.service_id}, ${stepId}, ${day}, ${time}) returning id`;
    await sql`update glow.plan_steps set status = 'booked' where id = ${stepId}`;
    return `/cabinet/appointments/${created.id}`;
  });
}
