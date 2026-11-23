import { cabinet } from "../../lib/practice";
import { clientBalance } from "../../lib/balances";
import type { SlotProps } from "../tier/slots";
import { bounds } from "./data";

export async function goalPreview({ to, clientId }: SlotProps["finances"]) {
  if (clientId) return null;
  return cabinet(async (sql) => {
    const [r] =
      await sql`select coalesce(sum(amount_sum),0) as amount from glow.charges where recorded_on between ${bounds(to.slice(0, 7)).first} and ${to}`;
    return { value: Number(r.amount), unit: "сум", label: "Выручка месяца для сравнения с целью" };
  });
}
export async function forecastPreview({ to, clientId }: SlotProps["finances"]) {
  if (clientId) return null;
  return cabinet(async (sql) => {
    const range = bounds(to.slice(0, 7));
    const [r] = await sql`select count(*)::int as n from glow.appointments a where status='booked'
      and scheduled_on between greatest(${range.first}::date,glow.business_date()) and ${range.last}
      and not exists(select from glow.visits where appointment_id=a.id)`;
    return { value: r.n, label: "Незакрытых записей до конца месяца" };
  });
}
export async function cashPreview({ to, clientId }: SlotProps["finances"]) {
  if (clientId) return null;
  return cabinet(async (sql) => {
    const [r] = await sql`select incoming-outgoing as amount from glow.cash_day(${to})`;
    return {
      value: Number(r.amount),
      unit: "сум",
      label: "Наличными от клиентов за последний день периода с учётом возвратов",
    };
  });
}
export async function debtPreview({ clientId }: { clientId: string }) {
  return cabinet(async (sql) => {
    const debt = Number((await clientBalance(sql, clientId)).debt);
    return debt ? { value: debt, unit: "сум", label: "Долг клиентки, для которого можно задать срок" } : null;
  });
}
export async function installmentPreview({ clientId }: SlotProps["client"]) {
  return cabinet(async (sql) => {
    const [r] =
      await sql`select sum(coalesce((select sum(remaining) from glow.profit_open_dues d where d.plan_id=p.id),glow.course_to_finance(p.id))) as amount from glow.plans p where client_id=${clientId} and status='active'`;
    return Number(r.amount) > 0
      ? {
          value: Number(r.amount),
          unit: "сум",
          label: "Стоимость активных курсов после привязанных к ним оплат",
        }
      : null;
  });
}
export async function depositPreview({ appointmentId, visitId, status }: SlotProps["appointment"]) {
  if (visitId || status !== "booked") return null;
  return cabinet(async (sql) => {
    const [r] = await sql`select coalesce(st.estimate_sum,s.price_sum) as amount from glow.appointments a
      left join glow.plan_steps st on st.id=a.plan_step_id left join glow.services s on s.id=a.service_id where a.id=${appointmentId}`;
    return r?.amount != null
      ? { value: Number(r.amount), unit: "сум", label: "Цена процедуры в этой записи" }
      : null;
  });
}
export async function purchasesPreview() {
  return cabinet(async (sql) => {
    const [r] = await sql`select count(*)::int as n from glow.batches`;
    return { value: r.n, label: "Партий препаратов в кабинете" };
  });
}
export async function marginsPreview() {
  return cabinet(async (sql) => {
    const [r] = await sql`select count(*)::int as n from glow.service_passports where norm_milli>0`;
    return r.n ? { value: r.n, label: "Услуг с нормой расхода препарата" } : null;
  });
}
