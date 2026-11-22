import Link from "next/link";
import { Button, Field, Input, Row, Section, Stack } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { cabinet, dateText, validDay, windowText } from "../../lib/practice";
import { quickAppointment, resolveAgreement } from "./actions";

type Appointment = { id: string; name: string; time: string; service: string | null; visit_id: string | null };
type Agreement = { id: string; client_id: string; name: string; note: string; from: string | null; to: string | null };

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day: requested } = await searchParams;
  const data = await cabinet(async sql => {
    const [clock] = await sql<{ day: string; time: string }[]>`
      select glow.business_date()::text as day, to_char(now() at time zone 'Asia/Tashkent', 'HH24:MI') as time`;
    const day = typeof requested === "string" && validDay(requested) ? requested : clock.day;
    return {
      clock, day,
      clients: await sql<{ id: string; name: string }[]>`select id, name from glow.clients order by name, id`,
      services: await sql<{ name: string }[]>`select name from glow.services order by name`,
      appointments: await sql<Appointment[]>`
        select a.id, c.name, to_char(a.scheduled_at, 'HH24:MI') as time, s.name as service, v.id as visit_id
        from glow.appointments a join glow.clients c on c.id = a.client_id
        left join glow.services s on s.id = a.service_id left join glow.visits v on v.appointment_id = a.id
        where a.scheduled_on = ${day} order by a.scheduled_at, a.created_at`,
      agreements: await sql<Agreement[]>`
        select a.id, a.client_id, c.name, a.note, a.window_from::text as "from", a.window_to::text as "to"
        from glow.agreements a join glow.clients c on c.id = a.client_id
        where a.resolved_on is null order by a.window_from nulls last, a.created_on, a.id`,
    };
  });
  const { clock, day } = data;
  return <Stack>
    <h1>{day === clock.day ? "Сегодня" : "Расписание"}</h1>
    <form action="/cabinet" method="get"><Row>
      <Input type="date" label="День расписания" name="day" defaultValue={day} required />
      <Button>Показать</Button>
      {day !== clock.day && <Link href="/cabinet">К сегодняшнему дню</Link>}
    </Row></form>
    <Section title={`Записи · ${dateText(day)}`}>
      {data.appointments.length ? <ul>{data.appointments.map(appointment => <li key={appointment.id}>
        <Link href={`/cabinet/appointments/${appointment.id}`}>{appointment.time} · {appointment.name}</Link>
        {appointment.service && ` · ${appointment.service}`}
        {appointment.visit_id && " · Завершён"}
      </li>)}</ul> : <p>На этот день записей пока нет.</p>}
    </Section>
    <Section title="Быстрая запись" id="quick-appointment">
      <MutationForm key={day} save={quickAppointment} submit="Записать">
        <Input label="Имя нового клиента" name="name" maxLength={160} />
        {data.clients.length > 0 && <Field label="Существующий клиент"><select name="clientId">
          <option value="">Выберите клиента</option>
          {data.clients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}
        </select></Field>}
        <Row>
          <Input type="date" label="Дата записи" name="day" defaultValue={day} required />
          <Input type="time" label="Время записи" name="time" defaultValue={clock.time} required />
        </Row>
        <Input label="Услуга" name="service" list="services" maxLength={160} />
        <datalist id="services">{data.services.map(service => <option key={service.name} value={service.name} />)}</datalist>
      </MutationForm>
    </Section>
    <Section title="Кому написать" id="agreements">
      {data.agreements.length ? <ul>{data.agreements.map(agreement => <li key={agreement.id}>
        <Stack>
          <p><Link href={`/cabinet/clients/${agreement.client_id}#agreements`}>{agreement.name}</Link> · {agreement.note}</p>
          <p>{windowText(agreement.from, agreement.to)}</p>
          <form action={resolveAgreement.bind(null, agreement.id, day)}><Button>Отметить выполненным</Button></form>
        </Stack>
      </li>)}</ul> : <p>Открытых договорённостей пока нет.</p>}
    </Section>
  </Stack>;
}
