import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Input, Row, Section, Stack } from "../../../../components/ui";
import { MutationForm } from "../../../../components/ui/mutation-form";
import { clientBalance } from "../../../../lib/balances";
import { visitHistory } from "../../../../lib/history";
import type { Photo } from "../../../../lib/photo-metadata";
import { cabinet, dateText, money, requireId, windowText } from "../../../../lib/practice";
import { reschedule } from "../../actions";
import { closeVisit } from "../../visit-actions";
import { VisitDetails } from "../../visit-details";
import { FinishForm, type BatchChoice } from "../finish-form";
import { PhotoCapture } from "../photo-capture";

type Appointment = {
  client_id: string; client: string; day: string; time: string; service: string | null; price: string | null;
  contraindications: string; notes: string; visit: string | null; step: number | null;
};

export default async function AppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  const id = requireId((await params).id);
  const data = await cabinet(async sql => {
    const [appointment] = await sql<Appointment[]>`
      select c.id as client_id, c.name as client, c.contraindications, c.notes, a.scheduled_on::text as day,
        to_char(a.scheduled_at, 'HH24:MI') as time, s.name as service, coalesce(p.estimate_sum, s.price_sum) as price,
        v.id as visit, p.position as step
      from glow.appointments a join glow.clients c on c.id = a.client_id
      left join glow.plan_steps p on p.id = a.plan_step_id
      left join glow.services s on s.id = coalesce(a.service_id, p.service_id)
      left join glow.visits v on v.appointment_id = a.id where a.id = ${id}`;
    if (!appointment) notFound();
    const history = await visitHistory(sql, appointment.client_id, null, appointment.day, 2);
    const last = history.find(item => item.id !== appointment.visit);
    const current = appointment.visit ? (await visitHistory(sql, appointment.client_id, appointment.visit))[0] : null;
    const photos = await sql<Photo[]>`select id, kind, angle from glow.photos
      where appointment_id = ${id} and uploaded_at is not null order by created_at, id`;
    const balance = await clientBalance(sql, appointment.client_id);
    const batches = current ? [] : await sql<BatchChoice[]>`
      select id, name, series, quantity, unit from glow.batch_balances
      where quantity > 0 and expires_on >= glow.business_date() order by expires_on, name, series`;
    const [agreement] = current ? await sql<{ note: string; from: string | null; to: string | null }[]>`
      select note, window_from::text as "from", window_to::text as "to" from glow.agreements
      where visit_id = ${current.id} order by id limit 1` : [];
    return { appointment, last, current, photos, balance, batches, agreement };
  });
  const { appointment, last, current, balance } = data;
  const clientPath = `/cabinet/clients/${appointment.client_id}`;
  return <Stack>
    <h1>{appointment.client}</h1>
    <p>{dateText(appointment.day)} · {appointment.time}{appointment.service && ` · ${appointment.service}`}</p>
    <Link href={clientPath}>Карточка клиента</Link>
    {appointment.contraindications && <p><strong>Противопоказания.</strong> {appointment.contraindications}</p>}
    {appointment.notes && <p>{appointment.notes}</p>}
    <Section title="Прошлый визит">
      {last ? <VisitDetails visit={last} back={`/cabinet/appointments/${id}`} /> : <p>Прошлых визитов пока нет.</p>}
    </Section>
    {current ? <>
      <Section title="Приём завершён">
        <VisitDetails visit={current} />
        <p>Аванс <strong data-testid="remaining-advance">{money(balance.advance)}</strong></p>
        <p>Долг <strong data-testid="remaining-debt">{money(balance.debt)}</strong></p>
        {appointment.step && <p data-testid="finished-step">Шаг {appointment.step} · Сделано</p>}
        {data.agreement && <p>{data.agreement.note} · {windowText(data.agreement.from, data.agreement.to)}</p>}
        <Row>
          <Link href={`${clientPath}#finances`}>Деньги клиента</Link>
          <Link href={`${clientPath}#plans`}>План клиента</Link>
          <Link href="/cabinet">На «Сегодня»</Link>
        </Row>
      </Section>
      <details><summary>Добавить фото после приёма</summary>
        <PhotoCapture appointmentId={id} initial="after" initialPhotos={[]} />
      </details>
    </> : <>
      <FinishForm appointmentId={id} requestKey={randomUUID()} save={closeVisit.bind(null, id)}
        service={appointment.service ?? ""} price={appointment.price ?? ""} batches={[...data.batches]}
        photos={[...data.photos]} advance={money(balance.advance)} />
      <details><summary>Перенести запись</summary>
        <MutationForm save={reschedule.bind(null, id)} submit="Перенести">
          <Row>
            <Input type="date" label="Новая дата" name="day" defaultValue={appointment.day} required />
            <Input type="time" label="Новое время" name="time" defaultValue={appointment.time} required />
          </Row>
        </MutationForm>
      </details>
    </>}
  </Stack>;
}
