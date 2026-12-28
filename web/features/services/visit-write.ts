import { recordProtocol } from "./protocol-write";
import type { TransactionSql } from "postgres";
import { can } from "../../lib/features";
import { field, InputError } from "../../lib/practice";

/** Вызывается только для первого закрытия и в той же транзакции, что деньги и склад. */
export async function saveServiceVisit(sql: TransactionSql, visitId: string, data: FormData) {
  const discounts = await can("discounts", sql);
  const passport = await can("servicePassport", sql);
  if (discounts || passport) {
    const [row] = await sql`select c.client_id,c.discount_sum,p.product_id,p.norm_milli from glow.charges c
      left join glow.service_passports p on p.service_id=c.service_id where c.visit_id=${visitId} and c.service_id is not null`;
    const reason = discounts && Number(row.discount_sum) > 0 ? field(data, "discountReason", 240) : "";
    if (discounts && Number(row.discount_sum) > 0 && !reason) throw new InputError("Укажите причину скидки.");
    if (reason || (passport && row.norm_milli)) {
      await sql`insert into glow.service_visit_details(client_id,visit_id,discount_reason,product_id,norm_milli)
        values(${row.client_id},${visitId},${reason},${passport ? row.product_id : null},${passport ? row.norm_milli : null})`;
    }
  }
  if (await can("protocols", sql)) await recordProtocol(sql, visitId, data);
  { // Проверка существующего курса обязательна и после смены тарифа.
    const [mismatch] = await sql`select 1 from glow.visits v join glow.appointments a on a.id=v.appointment_id
      join glow.plan_steps s on s.id=a.plan_step_id join glow.service_courses c on c.plan_id=s.plan_id
      join glow.charges ch on ch.visit_id=v.id where v.id=${visitId} and ch.service_id<>s.service_id`;
    if (mismatch) throw new InputError("Выбрана другая услуга. Проверьте услугу шага курса.");
    // Существующее закрытие уже отмечает связанный шаг как выполненный.
    await sql`update glow.plans p set status='completed' from glow.service_courses c where c.plan_id=p.id and p.status='active'
      and p.id=(select s.plan_id from glow.visits v join glow.appointments a on a.id=v.appointment_id
        join glow.plan_steps s on s.id=a.plan_step_id where v.id=${visitId})
      and not exists (select from glow.plan_steps s where s.plan_id=p.id and s.status<>'done')`;
  }
}
