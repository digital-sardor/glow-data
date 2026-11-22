import Link from "next/link";
import { notFound } from "next/navigation";
import { Input, Row, Section, Stack } from "../../../../components/ui";
import { MutationForm } from "../../../../components/ui/mutation-form";
import { cabinet, dateText, requireId } from "../../../../lib/practice";
import { reschedule } from "../../actions";

type Appointment = {
  client_id: string; client: string; day: string; time: string; service: string | null;
  contraindications: string; notes: string; visit: string | null;
};

export default async function AppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  const id = requireId((await params).id);
  const data = await cabinet(async sql => {
    const [appointment] = await sql<Appointment[]>`
      select c.id as client_id, c.name as client, c.contraindications, c.notes, a.scheduled_on::text as day,
        to_char(a.scheduled_at, 'HH24:MI') as time, s.name as service, v.id as visit
      from glow.appointments a join glow.clients c on c.id = a.client_id
      left join glow.services s on s.id = a.service_id left join glow.visits v on v.appointment_id = a.id
      where a.id = ${id}`;
    if (!appointment) notFound();
    const [last] = await sql<{ id: string; day: string }[]>`
      select id, visited_on::text as day from glow.visits
      where client_id = ${appointment.client_id} and id is distinct from ${appointment.visit}
      order by visited_on desc, id limit 1`;
    return { appointment, last };
  });
  const { appointment, last } = data;
  return <Stack>
    <h1>{appointment.client}</h1>
    <p>{dateText(appointment.day)} · {appointment.time}{appointment.service && ` · ${appointment.service}`}</p>
    <Link href={`/cabinet/clients/${appointment.client_id}`}>Карточка клиента</Link>
    {appointment.contraindications && <p><strong>Противопоказания.</strong> {appointment.contraindications}</p>}
    {appointment.notes && <p>{appointment.notes}</p>}
    <Section title="Прошлый визит">
      <p>{last ? dateText(last.day) : "Прошлых визитов пока нет."}</p>
    </Section>
    {appointment.visit ? <p>Приём завершён.</p> : <details><summary>Перенести запись</summary>
      <MutationForm save={reschedule.bind(null, id)} submit="Перенести">
        <Row>
          <Input type="date" label="Новая дата" name="day" defaultValue={appointment.day} required />
          <Input type="time" label="Новое время" name="time" defaultValue={appointment.time} required />
        </Row>
      </MutationForm>
    </details>}
  </Stack>;
}
