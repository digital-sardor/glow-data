import type { TransactionSql } from "postgres";
import { dateWindow, field, InputError } from "./practice";

export const stepLabels = {
  proposed: "Предложено", agreed: "Согласовано", booked: "Записано",
  done: "Сделано", postponed: "Отложено", declined: "Отказ",
} as const;
export const planLabels = { active: "Активный", completed: "Завершён", stopped: "Остановлен" } as const;

export type StepStatus = keyof typeof stepLabels;
export type PlanStatus = keyof typeof planLabels;
export type PlanStep = {
  id: string; position: number; service: string; minutes: number | null; from: string | null; to: string | null;
  estimate: string | null; status: StepStatus; appointment: string | null;
};
export type Plan = { id: string; name: string; status: PlanStatus; steps: PlanStep[] };

export const editableSteps = ["proposed", "agreed", "postponed", "declined"] as const;

export function plansFor(sql: TransactionSql, clientId: string) {
  return sql<Plan[]>`
    select p.id, p.name, p.status, coalesce(steps.rows, '[]') as steps
    from glow.plans p left join lateral (
      select jsonb_agg(jsonb_build_object('id', s.id, 'position', s.position, 'service', service.name, 'minutes', service.minutes,
        'from', s.window_from, 'to', s.window_to, 'estimate', s.estimate_sum::text,
        'status', s.status, 'appointment', a.id) order by s.position) as rows
      from glow.plan_steps s join glow.services service on service.id = s.service_id
      left join glow.appointments a on a.plan_step_id = s.id where s.plan_id = p.id
    ) steps on true
    where p.client_id = ${clientId} order by p.status <> 'active', p.name, p.id`;
}

export async function nextWindow(sql: TransactionSql, data: FormData) {
  const mode = field(data, "nextWindow", 16);
  switch (mode) {
    case "2": {
      // «Через 2 недели» (D-043): окно 14–17 дней — та же логика, что у «3–4 недель», только короче.
      const [preset] = await sql<{ from: string; to: string }[]>`
        select (glow.business_date() + 14)::text as "from", (glow.business_date() + 17)::text as "to"`;
      return { ...preset, agreement: "Написать о следующей процедуре через 2 недели" };
    }
    case "3-4": {
      const [preset] = await sql<{ from: string; to: string }[]>`
        select (glow.business_date() + 21)::text as "from", (glow.business_date() + 28)::text as "to"`;
      return { ...preset, agreement: "Написать о следующей процедуре через 3–4 недели" };
    }
    case "custom": {
      const { from, to } = dateWindow(data);
      const [clock] = await sql<{ today: string }[]>`select glow.business_date()::text as today`;
      if (!from || !to || from < clock.today) throw new InputError("Укажите окно следующего этапа начиная с сегодняшнего дня.");
      return { from, to, agreement: "Написать о следующей процедуре" };
    }
    case "": return null;
    default: throw new InputError("Выберите окно следующего этапа.");
  }
}

export async function addPlanStep(sql: TransactionSql, planId: string, clientId: string,
  serviceId: string, from: string | null, to: string | null, estimate: number | null, status: StepStatus) {
  await sql`
    insert into glow.plan_steps (plan_id, client_id, service_id, position, window_from, window_to, estimate_sum, status)
    select ${planId}, ${clientId}, ${serviceId}, coalesce(max(position), 0) + 1, ${from}, ${to}, ${estimate}, ${status}
    from glow.plan_steps where plan_id = ${planId}`;
}

export async function agreeNextStep(sql: TransactionSql, clientId: string, appointmentId: string,
  serviceId: string, from: string, to: string, estimate: number) {
  const [linked] = await sql<{ plan_id: string; position: number; status: PlanStatus }[]>`
    select s.plan_id, s.position, p.status from glow.appointments a
    join glow.plan_steps s on s.id = a.plan_step_id join glow.plans p on p.id = s.plan_id where a.id = ${appointmentId}`;
  let planId = linked?.status === "active" ? linked.plan_id : undefined;
  // An unlinked appointment cannot reschedule an existing course by accident.
  if (!linked) {
    const [existing] = await sql`select 1 from glow.plans where client_id=${clientId} and status='active' limit 1`;
    if (existing) return; // the reminder is recorded separately
  }
  if (!planId) {
    const [plan] = await sql<{ id: string }[]>`insert into glow.plans (client_id, name)
      values (${clientId}, 'План процедур') returning id`;
    planId = plan.id;
  }
  const position = linked?.plan_id === planId ? linked.position : 0;
  const [changed] = await sql`
    update glow.plan_steps set window_from = ${from}, window_to = ${to}, status = 'agreed'
    where id = (select id from glow.plan_steps where plan_id = ${planId} and position > ${position}
      and status in ('proposed', 'agreed', 'postponed') and service_id=${serviceId} order by position limit 1)
    returning id`;
  if (!changed) await addPlanStep(sql, planId, clientId, serviceId, from, to, estimate, "agreed");
}
