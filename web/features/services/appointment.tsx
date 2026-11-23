import { Usage } from "./visit-extras";
import type { SlotProps } from "../tier/slots";
import { cabinet } from "../../lib/practice";
import { previousPreset } from "./presets";
import { RepeatButton, WindowButton } from "./fields";

export async function RepeatVisit({ appointmentId }: SlotProps["appointmentFields"]) {
  const last = await cabinet(async sql => await previousPreset(sql, appointmentId) ?? false as const);
  return last && <RepeatButton preset={last.preset} missing={last.needsBatch && !last.preset.batch} />;
}
async function CycleWindow({ appointmentId }: SlotProps["appointmentFields"]) {
  const [row] = await cabinet(sql => sql<{ service: string; from: string; to: string }[]>`
    select s.name as service,greatest(glow.business_date(),least(a.scheduled_on,glow.business_date())+p.repeat_from_days)::text as "from",
      (least(a.scheduled_on,glow.business_date())+p.repeat_to_days)::text as "to"
    from glow.appointments a left join glow.plan_steps ps on ps.id=a.plan_step_id
    join glow.services s on s.id=coalesce(a.service_id,ps.service_id) join glow.service_passports p on p.service_id=s.id
    where a.id=${appointmentId} and least(a.scheduled_on,glow.business_date())+p.repeat_to_days >= glow.business_date()`);
  return row && <WindowButton service={row.service} range={{ from: row.from, to: row.to }} />;
}


export function PassportFields(props: SlotProps["appointmentFields"]) {
  return <><CycleWindow {...props}/><Usage {...props}/></>;
}
