import type { TransactionSql } from "postgres";
import { can } from "../../lib/features";

// Вызывается из транзакции закрытия. Срок и памятка фиксируются в том виде,
// в котором они действовали на приёме; последующая правка прайса их не меняет.
export async function recordProcedurePassport(
  sql: TransactionSql,
  visitId: string,
  serviceId: string,
  agreed: { from: string; to: string } | null,
) {
  if (!(await can("procedurePassport", sql))) return;
  await sql`insert into glow.medical_passport_entries(client_id,visit_id,service_id,service_name,aftercare,repeat_from,repeat_to,agreed)
    select v.client_id,v.id,s.id,s.name,coalesce(p.after_note,''),
      coalesce(${agreed?.from ?? null}::date,v.visited_on+p.repeat_from_days),
      coalesce(${agreed?.to ?? null}::date,v.visited_on+p.repeat_to_days),${!!agreed}
    from glow.visits v cross join glow.services s left join glow.service_passports p on p.service_id=s.id
    where v.id=${visitId} and s.id=${serviceId}
    on conflict (cabinet_id,visit_id,service_id) do nothing`;
}
