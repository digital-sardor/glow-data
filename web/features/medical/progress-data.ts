import type { TransactionSql } from "postgres";
import type { PhotoKind } from "../../lib/photo-metadata";

export type ProgressPhoto = {
  id: string;
  day: string;
  angle: string;
  kind: PhotoKind;
  groupId: string | null;
  step: number | null;
};
export type ProgressStep = {
  groupId: string;
  title: string;
  step: number;
  day: string | null;
  done: boolean;
};
export function progressPhotos(sql: TransactionSql, clientId: string) {
  return sql<ProgressPhoto[]>`select p.id,p.angle,p.kind,
    coalesce(v.visited_on,a.scheduled_on,(p.created_at at time zone 'Asia/Tashkent')::date)::text as day,
    ps.plan_id as "groupId",ps.position as step from glow.photos p
    left join glow.visits v on v.id=p.visit_id and v.client_id=p.client_id
    left join glow.appointments a on a.id=coalesce(p.appointment_id,v.appointment_id) and a.client_id=p.client_id
    left join glow.plan_steps ps on ps.id=a.plan_step_id and ps.client_id=p.client_id
    where p.client_id=${clientId} and p.uploaded_at is not null
    order by day,coalesce(a.scheduled_at,'00:00'),case p.kind when 'before' then 0 when 'after' then 1 else 2 end,p.created_at,p.id`;
}

export function progressSteps(sql: TransactionSql, clientId: string) {
  return sql<ProgressStep[]>`select ps.plan_id as "groupId",pl.name as title,ps.position as step,
    coalesce(v.visited_on,a.scheduled_on,ps.window_from)::text as day, (v.id is not null or ps.status='done') as done
    from glow.plans pl join glow.plan_steps ps on ps.plan_id=pl.id
    left join glow.appointments a on a.plan_step_id=ps.id left join glow.visits v on v.appointment_id=a.id
    where pl.client_id=${clientId} order by pl.name,pl.id,ps.position`;
}
