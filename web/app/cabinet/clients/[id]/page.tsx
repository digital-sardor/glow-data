import Link from "next/link";
import { notFound } from "next/navigation";
import { Field, Input, Row, Section, Stack } from "../../../../components/ui";
import { MutationForm } from "../../../../components/ui/mutation-form";
import { clientBalance } from "../../../../lib/balances";
import { visitHistory } from "../../../../lib/history";
import { clientEntries } from "../../../../lib/ledger-history";
import type { Photo } from "../../../../lib/photo-metadata";
import { plansFor } from "../../../../lib/plans";
import { businessClock, cabinet, dateText, requireId, windowText } from "../../../../lib/practice";
import { addAgreement, saveClient } from "../../actions";
import { ClientPlans } from "../../client-plans";
import { ClientBalance } from "../../client-balance";
import { PhotoLinks, VisitDetails } from "../../visit-details";
import { ClientFields, type Client } from "../client-fields";

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const id = requireId((await params).id);
  const data = await cabinet(async sql => {
    const [client] = await sql<Client[]>`select id, name, phone, source, contraindications, notes from glow.clients where id = ${id}`;
    if (!client) notFound();
    return {
      client,
      plans: await plansFor(sql, id),
      clock: await businessClock(sql),
      balance: await clientBalance(sql, id),
      entries: await clientEntries(sql, id),
      history: await visitHistory(sql, id),
      unlinkedPhotos: await sql<Photo[]>`
        select id, kind, angle from glow.photos where client_id = ${id}
          and visit_id is null and appointment_id is null and uploaded_at is not null order by created_at`,
      appointments: await sql<{ id: string; day: string; time: string; service: string | null; visit: string | null }[]>`
        select a.id, a.scheduled_on::text as day, to_char(a.scheduled_at, 'HH24:MI') as time, s.name as service, v.id as visit
        from glow.appointments a left join glow.services s on a.service_id = s.id
        left join glow.visits v on v.appointment_id = a.id
        where a.client_id = ${id} order by a.scheduled_on desc, a.scheduled_at desc`,
      agreements: await sql<{ id: string; note: string; from: string | null; to: string | null; done: boolean }[]>`
        select id, note, window_from::text as "from", window_to::text as "to", resolved_on is not null as done
        from glow.agreements where client_id = ${id} order by created_on desc, id`,
    };
  });

  return <Stack>
    <h1>{data.client.name}</h1>
    <Section title="Карточка клиента">
      <dl>
        <dt>Телефон</dt><dd>{data.client.phone || "—"}</dd>
        <dt>Источник</dt><dd>{data.client.source || "—"}</dd>
        <dt>Противопоказания</dt><dd>{data.client.contraindications || "—"}</dd>
        <dt>Заметки</dt><dd>{data.client.notes || "—"}</dd>
      </dl>
      <details><summary>Редактировать карточку</summary>
        <MutationForm save={saveClient.bind(null, id)} submit="Сохранить карточку"><ClientFields client={data.client} /></MutationForm>
      </details>
    </Section>
    <Section title="Записи">
      {data.appointments.length ? <ul>{data.appointments.map(appointment => <li key={appointment.id}>
        <Link href={`/cabinet/appointments/${appointment.id}`}>{dateText(appointment.day)} · {appointment.time}</Link>
        {appointment.service && ` · ${appointment.service}`}{appointment.visit && " · Завершён"}
      </li>)}</ul> : <p>Записей пока нет.</p>}
    </Section>
    <Section title="История процедур">
      {data.history.length ? <ol>{data.history.map(visit => <li key={visit.id}><VisitDetails visit={visit} back={`/cabinet/clients/${id}`} /></li>)}</ol> :
        <p>Завершённых процедур пока нет.</p>}
      {data.unlinkedPhotos.length > 0 && <>
        <h3>Фото без визита</h3>
        <PhotoLinks photos={data.unlinkedPhotos} />
      </>}
    </Section>
    <ClientPlans clientId={id} plans={[...data.plans]} clock={data.clock} />
    <ClientBalance clientId={id} totals={data.balance} entries={[...data.entries]} />
    <Section title="Договорённости" id="agreements">
      {data.agreements.length > 0 && <ul>{data.agreements.map(agreement => <li key={agreement.id}>
        {agreement.note} · {windowText(agreement.from, agreement.to)}{agreement.done && " · Выполнено"}
      </li>)}</ul>}
      <MutationForm save={addAgreement.bind(null, id)} submit="Добавить договорённость">
        <Field label="О чём договорились"><textarea name="note" maxLength={1000} required /></Field>
        <Row><Input type="date" label="С" name="from" /><Input type="date" label="По" name="to" /></Row>
      </MutationForm>
    </Section>
  </Stack>;
}
