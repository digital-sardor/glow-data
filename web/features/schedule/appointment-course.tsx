import { randomUUID } from "node:crypto";
import { Disclosure } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { plural } from "../../components/clients/format";
import { businessClock, cabinet } from "../../lib/practice";
import type { SlotProps } from "../tier/slots";
import { CoursePlanFields } from "./course-plan-fields";
import { saveGroup } from "./planning-actions";

/** «Запись курса» на закрытом приёме (K, 24.11): приём — шаг плана или процедура курса этой услуги, и в плане
    остались незаписанные процедуры — одна строка «Записать весь курс» с предпросмотром дат, как в плане клиентки. */
export async function AppointmentCourse({ appointmentId, clientId, visitId }: SlotProps["appointment"]) {
  if (!visitId) return null;
  const data = await cabinet(async sql => {
    const [plan] = await sql<{ id: string; windows: (string | null)[] }[]>`
      select p.id, array_agg(st.window_from::text order by st.position) as windows
      from glow.plans p join glow.plan_steps st on st.cabinet_id = p.cabinet_id and st.plan_id = p.id
      where p.client_id = ${clientId} and p.status = 'active' and st.status in ('proposed', 'agreed', 'postponed')
        and (exists (select from glow.appointments a join glow.plan_steps x on x.cabinet_id = a.cabinet_id and x.id = a.plan_step_id
              where a.id = ${appointmentId} and x.plan_id = p.id)
          or exists (select from glow.service_courses sc join glow.appointments a on a.cabinet_id = sc.cabinet_id and a.service_id = sc.service_id
              where sc.plan_id = p.id and a.id = ${appointmentId}))
      group by p.id order by p.id limit 1`;
    // Не null: cabinet() считает пустой результат потерянной сессией и уводит на вход.
    return { plan: plan ?? null, day: (await businessClock(sql)).day };
  });
  const { plan, day } = data;
  if (!plan) return null;
  const steps = plan.windows.length;
  const windows = plan.windows.filter((value): value is string => Boolean(value));
  const every = windows.length >= 2 ? Math.max(1, Math.round((Date.parse(windows[1]) - Date.parse(windows[0])) / 86400000)) : 14;
  const start = windows[0] && windows[0] > day ? windows[0] : day;
  return <section id="appointment-course" aria-label="Запись курса">
    <Disclosure summary={`Записать весь курс · ${steps} ${plural(steps, "процедура", "процедуры", "процедур")}`} icon="today">
      <MutationForm save={saveGroup.bind(null, clientId)} submit="Записать курс" variant="primary" done="Приёмы записаны">
        <input type="hidden" name="requestKey" value={randomUUID()} />
        <CoursePlanFields planId={plan.id} steps={steps} date={start} every={every} />
      </MutationForm>
    </Disclosure>
  </section>;
}
