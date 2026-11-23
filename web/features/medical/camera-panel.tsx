import type { Photo } from "../../lib/photo-metadata";
import { cabinet } from "../../lib/practice";
import { CameraEditor } from "./camera";
import { MedicalDisclosure } from "./disclosure";

export async function CameraPanel({ appointmentId, status }: { appointmentId: string; status: string }) {
  if (status !== "booked") return null;
  const data = await cabinet(async (sql) => {
    const [a] = await sql`select a.client_id,a.scheduled_on::text as day,a.scheduled_at::text as time,
      coalesce(actual.name,s.name,'') as service from glow.appointments a
      left join glow.plan_steps ps on ps.id=a.plan_step_id left join glow.services s on s.id=coalesce(a.service_id,ps.service_id)
      left join glow.visits v on v.appointment_id=a.id left join lateral (select s.name from glow.charges c
        join glow.services s on s.id=c.service_id where c.visit_id=v.id and c.reversal_of is null
        and not exists(select from glow.charges r where r.reversal_of=c.id) order by c.id limit 1) actual on true
      where a.id=${appointmentId}`;
    if (!a) return null;
    const previous = await sql<
      { id: string; angle: string }[]
    >`select distinct on(lower(btrim(p.angle))) p.id,p.angle
      from glow.photos p left join glow.visits v on v.id=p.visit_id left join glow.appointments ap on ap.id=coalesce(p.appointment_id,v.appointment_id)
      where p.client_id=${a.client_id} and p.uploaded_at is not null and ap.id<>${appointmentId}
        and (coalesce(v.visited_on,ap.scheduled_on),ap.scheduled_at,ap.id)<(${a.day}::date,${a.time}::time,${appointmentId}::uuid)
      order by lower(btrim(p.angle)),coalesce(v.visited_on,ap.scheduled_on) desc,ap.scheduled_at desc,p.created_at desc,p.id desc`;
    const current = await sql<
      Photo[]
    >`select id,angle,kind from glow.photos where appointment_id=${appointmentId}
      and uploaded_at is not null order by created_at,id`;
    const services = await sql<
      { name: string; angles: string[] }[]
    >`select s.name,m.angles from glow.medical_service_angles m
      join glow.services s on s.id=m.service_id where cardinality(m.angles)>0`;
    return { previous, current, services, service: String(a.service) };
  });
  if (!data) return null;
  return (
    <MedicalDisclosure open id="medical-camera" summary="Съёмка по ракурсам" icon="camera">
      <CameraEditor appointmentId={appointmentId} {...data} />
    </MedicalDisclosure>
  );
}
export function ClosedCamera(props: { appointmentId: string; status: string; visitId: string | null }) {
  return props.visitId ? <CameraPanel {...props} /> : null;
}
