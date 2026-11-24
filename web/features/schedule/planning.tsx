import { randomUUID } from "node:crypto";
import { ActionLink, Disclosure, Input, Row, Section } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { durationText } from "../../components/ui/week";
import { businessClock, cabinet, dateText, windowText } from "../../lib/practice";
import { CourseFields } from "./course-fields";
import { GapForm } from "./gap-form";
import { addWaiting, endWaiting, saveGroup } from "./planning-actions";
import { quickLink } from "./slot-link";
import { gapSuggestions } from "./suggestions";
import { defaultDuration } from "./time";
import { waitingList } from "./waitlist";

export async function ScheduleGaps({ date }: { date: string }) {
  const { from, days } = await cabinet(async sql => {
    const { day } = await businessClock(sql);
    const from = date < day ? day : date;
    return { from, days: await gapSuggestions(sql, from, defaultDuration) };
  });
  return <Section id="schedule-gaps" title="День без дыр" className="schedule-planning">
    <Disclosure summary="Подобрать свободное время" icon="clock">
      <GapForm key={from} date={from} initial={{ error: "", minutes: defaultDuration, days }} />
    </Disclosure>
  </Section>;
}

export async function CourseBooking({ clientId }: { clientId: string }) {
  const data = await cabinet(async sql => {
    const [{ day }, plans, services] = await Promise.all([
      businessClock(sql),
      sql<{ id: string; name: string }[]>`select p.id, p.name from glow.plans p where p.client_id = ${clientId}
        and p.status = 'active' and exists (select from glow.plan_steps st where st.cabinet_id = p.cabinet_id and st.plan_id = p.id
          and st.status in ('proposed', 'agreed', 'postponed')) order by p.name, p.id`,
      sql<{ id: string; name: string }[]>`select id, name from glow.services order by name, id`,
    ]);
    return { day, plans: [...plans], services: [...services] };
  });
  return <Section id="schedule-course" title="Запись курса" className="schedule-planning">
    {data.services.length ? <Disclosure summary="Записать несколько приёмов" icon="course">
      <MutationForm save={saveGroup.bind(null, clientId)} submit="Записать курс" variant="primary" done="Приёмы записаны">
        <input type="hidden" name="requestKey" value={randomUUID()} />
        <CourseFields plans={data.plans} services={data.services} date={data.day} />
      </MutationForm>
    </Disclosure> : <p className="small muted">Сначала добавьте услугу в прайс.</p>}
  </Section>;
}

/* «Лист ожидания» (K, 24.11): в карточке — одна строка в подвале; на «Сегодня» — свёрнутая строка, только когда кто-то ждёт. */
export async function ClientWaiting({ clientId }: { clientId: string }) {
  const { entry } = await cabinet(async sql => {
    const [entry] = await sql<{ id: string; start: string | null; end: string | null; minutes: number; note: string }[]>`
      select id, earliest_on::text as start, latest_on::text as end, minutes, note
      from glow.schedule_waitlist where client_id = ${clientId} and resolved_at is null`;
    return { entry: entry ?? null };
  });
  return <div id="schedule-waiting">
    {entry ? <Disclosure icon="clock" summary={`Ждёт свободного окна · ${entry.start ? windowText(entry.start, entry.end) : "любая дата"} · ${durationText(entry.minutes)}${entry.note ? ` · ${entry.note}` : ""}`}>
      <MutationForm save={endWaiting.bind(null, entry.id, "client")} submit="Снять с ожидания" done="Ожидание закрыто"><></></MutationForm>
    </Disclosure> : <Disclosure summary="Добавить в лист ожидания" icon="clock">
      <MutationForm save={addWaiting.bind(null, clientId)} submit="Добавить в лист" done="Ожидание сохранено">
        <Row>
          <Input label="С даты" name="from" type="date" />
          <Input label="По дату" name="to" type="date" />
        </Row>
        <Input label="Длительность, мин" name="minutes" type="number" min={1} max={720} defaultValue={defaultDuration} required />
        <Input label="Пожелание" name="note" maxLength={240} />
      </MutationForm>
    </Disclosure>}
  </div>;
}

export async function ScheduleWaitlist({ date }: { date: string }) {
  const entries = await cabinet(async sql => {
    const { day } = await businessClock(sql);
    return waitingList(sql, date < day ? day : date);
  });
  if (!entries.length) return null;
  return <section id="schedule-waitlist" className="schedule-planning order-2" aria-label="Лист ожидания">
    <Disclosure summary={`Ждут свободного окна · ${entries.length}`} icon="clock">
      <ul className="ui-stack schedule-list">
        {entries.map(entry => <li key={entry.id}>
          <div className="schedule-list-label">
            <b>{entry.name}</b>
            <span className="small">{entry.start ? windowText(entry.start, entry.end) : "Любая дата"} · {durationText(entry.minutes)}{entry.note && ` · ${entry.note}`}</span>
          </div>
          {entry.suggestion ? <ActionLink href={quickLink(entry.suggestion.date, entry.suggestion.time, entry.minutes, entry.client_id)}>
            {dateText(entry.suggestion.date)} · {entry.suggestion.time}
          </ActionLink> : <span className="small muted">{entry.expired ? "Срок пожелания прошёл" : "Подходящих окон пока нет"}</span>}
          <MutationForm save={endWaiting.bind(null, entry.id, "today")} submit="Снять с ожидания" done="Ожидание закрыто">
            <input type="hidden" name="day" value={date} />
          </MutationForm>
        </li>)}
      </ul>
    </Disclosure>
  </section>;
}

export async function gapPreview({ date }: { date: string }) {
  const value = await cabinet(async sql => {
    const { day } = await businessClock(sql);
    return (await gapSuggestions(sql, date < day ? day : date, defaultDuration)).length;
  });
  return value ? { label: "Дней с окном на час", value } : null;
}

export async function waitlistPreview() {
  const value = await cabinet(async sql => {
    const [row] = await sql<{ count: number }[]>`select count(*)::int as count from glow.schedule_waitlist where resolved_at is null`;
    return row.count;
  });
  return value ? { label: "Клиенток ждут окно", value } : null;
}

export async function coursePreview({ clientId }: { clientId: string }) {
  const value = await cabinet(async sql => {
    const [row] = await sql<{ count: number }[]>`
      select count(*)::int as count from glow.plan_steps st join glow.plans p on p.cabinet_id = st.cabinet_id and p.id = st.plan_id
      where st.client_id = ${clientId} and p.status = 'active' and st.status in ('proposed', 'agreed', 'postponed')`;
    return row.count;
  });
  return value ? { label: "Незаписанных шагов плана", value } : null;
}
