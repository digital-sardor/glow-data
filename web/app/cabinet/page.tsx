import Link from "next/link";
import { ActionLink, Button, Disclosure, Empty, Field, Icon, Input, Money, PageHeader, Row, Section, Select, Tag } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { ThemeToggle } from "../../components/ui/shell";
import { businessClock, cabinet, dateText, validDay, windowText } from "../../lib/practice";
import { quickAppointment, resolveAgreement } from "./actions";
import { DayJump } from "./day-jump";

type Appointment = {
  id: string; client_id: string; name: string; time: string; service: string | null; minutes: number | null;
  visit_id: string | null; balance: string; price: string | null;
};
type Agreement = { id: string; client_id: string; name: string; note: string; from: string | null; to: string | null };

const ZERO = BigInt(0);
const weekdays = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"];
const addDays = (day: string, count: number) => {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
};
const longDate = (day: string) => new Intl.DateTimeFormat("ru-RU", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })
  .format(new Date(day + "T00:00:00Z")).replace(/^./, letter => letter.toUpperCase());
const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));

function AgreementRow({ agreement, day, today }: { agreement: Agreement; day: string; today: string }) {
  const late = agreement.to !== null && agreement.to < today;
  const due = !agreement.from || agreement.from <= today;
  // Компактно: кто и о чём одной строкой, окно — второй; действие — значком (на ноутбуке проявляется при наведении).
  return <li className="agree agree-compact" data-state={late ? "late" : due ? "due" : "wait"}>
    <div className="agree-body">
      <p><Link href={`/cabinet/clients/${agreement.client_id}#agreements`}>{agreement.name}</Link> · {agreement.note}</p>
      <small className="agree-window"><Icon name="window" />{windowText(agreement.from, agreement.to)}</small>
    </div>
    <form action={resolveAgreement.bind(null, agreement.id, day)} className="agree-act">
      <button className="icon-btn" aria-label="Отметить выполненным" title="Отметить выполненным"><Icon name="check" /></button>
    </form>
  </li>;
}

function AgreementGroup({ title, items, day, today, tone }: { title: string; items: Agreement[]; day: string; today: string; tone?: string }) {
  if (!items.length) return null;
  return <div className="agree-group" data-tone={tone}>
    <h3>{title}<span className="count" aria-hidden="true">{items.length}</span></h3>
    <ul className="enter-list">{items.map(agreement => <AgreementRow key={agreement.id} agreement={agreement} day={day} today={today} />)}</ul>
  </div>;
}

const hourLabel = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:00`;

// Время новой записи по умолчанию — ближайшие ровные 15 минут, не позже 23:45.
const nextSlot = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  const total = Math.min(23 * 60 + 45, Math.ceil((hours * 60 + minutes) / 15) * 15);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

export default async function TodayPage({ searchParams }: { searchParams: Promise<{ day?: string }> }) {
  const { day: requested } = await searchParams;
  const data = await cabinet(async sql => {
    const clock = await businessClock(sql);
    const day = typeof requested === "string" && validDay(requested) ? requested : clock.day;
    const monday = addDays(day, -((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7));
    return {
      clock, day, monday,
      clients: await sql<{ id: string; name: string }[]>`select id, name from glow.clients order by name, id`,
      services: await sql<{ name: string }[]>`select name from glow.services order by name`,
      week: await sql<{ day: string; count: number }[]>`
        select scheduled_on::text as day, count(*)::int as count from glow.appointments
        where scheduled_on between ${monday} and ${addDays(monday, 6)} group by scheduled_on`,
      appointments: await sql<Appointment[]>`
        select a.id, c.id as client_id, c.name, to_char(a.scheduled_at, 'HH24:MI') as time, s.name as service, s.minutes, s.price_sum::text as price,
          v.id as visit_id,
          (select coalesce(sum(case when p.kind = 'receipt' then p.amount_sum else -p.amount_sum end), 0)
             from glow.payments p where p.client_id = c.id)
          - (select coalesce(sum(ch.amount_sum), 0) from glow.charges ch where ch.client_id = c.id) as balance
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
  const isToday = day === clock.day;
  const counts = new Map(data.week.map(item => [item.day, item.count]));
  const done = data.appointments.filter(item => item.visit_id).length;
  const now = minutesOf(clock.time);
  const dueAgreements = data.agreements.filter(item => !item.from || item.from <= clock.day);
  const lateAgreements = dueAgreements.filter(item => item.to !== null && item.to < clock.day);
  const nowAgreements = dueAgreements.filter(item => !(item.to !== null && item.to < clock.day));
  const upcoming = data.agreements.filter(item => item.from && item.from > clock.day);
  const soonAgreements = upcoming.slice(0, 4);
  const laterAgreements = upcoming.slice(4);
  // Текущая запись и следующая за ней выделяются; завершённые — тише.
  const states = data.appointments.map(item => {
    const start = minutesOf(item.time);
    return item.visit_id ? "done" : isToday && now >= start && now < start + (item.minutes ?? 60) ? "now" : "ahead";
  });
  const nextIndex = isToday ? data.appointments.findIndex((item, index) => states[index] === "ahead" && minutesOf(item.time) >= now) : -1;
  const spans = data.appointments.map((item, index) => ({ start: minutesOf(item.time), end: minutesOf(item.time) + (item.minutes ?? 60), state: index === nextIndex ? "next" : states[index], name: item.name }));
  const scaleFrom = Math.min(9 * 60, ...spans.map(span => Math.floor(span.start / 60) * 60));
  const scaleTo = Math.max(20 * 60, ...spans.map(span => Math.ceil(span.end / 60) * 60));
  const at = (minutes: number) => `${((minutes - scaleFrom) / (scaleTo - scaleFrom)) * 100}%`;

  const appointments = data.appointments.length ? <>
    <div className="day-scale" aria-hidden="true">
      <div className="day-scale-track">
        {Array.from({ length: (scaleTo - scaleFrom) / 60 + 1 }, (_, index) => scaleFrom + index * 60).map(minutes =>
          <span key={minutes} className="day-tick" style={{ left: at(minutes) }}>{(minutes - scaleFrom) % 120 === 0 ? hourLabel(minutes) : ""}</span>)}
        {spans.map((span, index) => <i key={index} className="day-slot" data-state={span.state}
          style={{ left: at(span.start), width: `calc(${at(span.end)} - ${at(span.start)} - 2px)` }} title={span.name} />)}
        {isToday && now >= scaleFrom && now <= scaleTo && <b className="day-now" style={{ left: at(now) }} />}
      </div>
    </div>
    <ul className="appts enter-list">{data.appointments.map((appointment, index) => {
      const state = index === nextIndex ? "next" : states[index];
      const balance = BigInt(appointment.balance);
      return <li key={appointment.id}>
        <Link className="appt" data-state={state} href={`/cabinet/appointments/${appointment.id}`}
          aria-label={`${appointment.time} · ${appointment.name}`}>
          <span className="appt-time"><b>{appointment.time}</b>{appointment.minutes && <small>{appointment.minutes} мин</small>}</span>
          <span className="appt-who"><b>{appointment.name}</b><small>{appointment.service ?? "Услуга не указана"}</small></span>
          <span className="appt-money">
            {appointment.price && <b>{BigInt(appointment.price).toLocaleString("ru-RU")} <i>сум</i></b>}
            <small data-tone={balance < ZERO ? "bad" : balance > ZERO ? "accent" : undefined}>
              {balance < ZERO ? `долг ${(-balance).toLocaleString("ru-RU")}` : balance > ZERO ? `аванс ${balance.toLocaleString("ru-RU")}` : state === "done" ? "оплачено" : "без аванса"}
            </small>
          </span>
          <span className="appt-end">
            {state === "done" ? <Tag tone="good" icon="check">Завершён</Tag> :
              state === "now" ? <Tag tone="accent" now>Сейчас</Tag> :
              state === "next" ? <Tag tone="accent">Следующая</Tag> :
              balance < ZERO ? <Tag tone="bad">Долг {(-balance).toLocaleString("ru-RU")}</Tag> :
              balance > ZERO ? <Tag tone="accent">Аванс {balance.toLocaleString("ru-RU")}</Tag> :
              <Tag>Записан</Tag>}
          </span>
        </Link>
      </li>;
    })}</ul>
  </> : <Empty icon="today" title="На этот день записей пока нет.">Запишите клиента ниже — запись появится в списке по времени.</Empty>;

  return <div className="page">
    <PageHeader title={isToday ? "Сегодня" : "Расписание"} subtitle={longDate(day)}
      actions={<>
        <ThemeToggle />
        <ActionLink href="#quick-appointment" variant="primary" icon="plus" className="only-wide">Записать клиента</ActionLink>
      </>}>
      <nav className="week" aria-label="Неделя">
        {weekdays.map((label, index) => {
          const date = addDays(data.monday, index);
          const count = counts.get(date) ?? 0;
          return <Link key={date} href={date === clock.day ? "/cabinet" : `/cabinet?day=${date}`}
            aria-current={date === day ? "date" : undefined} data-today={date === clock.day ? "" : undefined}
            aria-label={`${dateText(date)}, записей: ${count}`}>
            <small>{label}</small><b>{Number(date.slice(8))}</b>
            <span className="dots" aria-hidden="true">{Array.from({ length: Math.min(count, 4) }, (_, dot) => <i key={dot} />)}</span>
          </Link>;
        })}
      </nav>
      <div className="week-nav">
        <Link className="icon-btn" href={`/cabinet?day=${addDays(data.monday, -7)}`} aria-label="Прошлая неделя"><Icon name="chevron-left" /></Link>
        <Link className="icon-btn" href={`/cabinet?day=${addDays(data.monday, 7)}`} aria-label="Следующая неделя"><Icon name="chevron-right" /></Link>
        <DayJump day={day} />
        {!isToday && <Link className="link-quiet" href="/cabinet">К сегодняшнему дню</Link>}
      </div>
    </PageHeader>

    <div className="cols cols-flow">
      <div className="col">
        <Section title={`Записи · ${dateText(day)}`} count={data.appointments.length}
          description={data.appointments.length ? `Завершено ${done} из ${data.appointments.length}` : undefined}>
          {appointments}
        </Section>
        <Section className="order-3" title="Быстрая запись" id="quick-appointment" icon="plus"
          description="Новый клиент создаётся сразу вместе с записью."
          action={<ActionLink href="#quick-appointment" size="sm" variant="secondary" icon="plus" className="quick-open">Открыть форму</ActionLink>}>
          <MutationForm key={day} save={quickAppointment} submit="Записать" variant="primary" icon="check">
            <Input label="Имя нового клиента" name="name" maxLength={160} autoComplete="off" placeholder="Например, Севара Рахимова" />
            {data.clients.length > 0 && <Field label="Существующий клиент"><Select name="clientId">
              <option value="">Выберите клиента</option>
              {data.clients.map(client => <option key={client.id} value={client.id}>{client.name}</option>)}
            </Select></Field>}
            <Row>
              <Input type="date" label="Дата записи" name="day" defaultValue={day} required />
              <Input type="time" label="Время записи" name="time" defaultValue={nextSlot(clock.time)} required />
            </Row>
            <Input label="Услуга" name="service" list="services" maxLength={160} autoComplete="off" />
            <datalist id="services">{data.services.map(service => <option key={service.name} value={service.name} />)}</datalist>
          </MutationForm>
        </Section>
      </div>
      <div className="col col-sticky">
        <Section className="order-2" title="Кому написать" id="agreements" icon="agreement" count={data.agreements.length}
          description={data.agreements.length ? `Срок пришёл: ${dueAgreements.length}${lateAgreements.length ? `, из них просрочено ${lateAgreements.length}` : ""}` : undefined}>
          {data.agreements.length ? <>
            <AgreementGroup title="Срок прошёл" items={lateAgreements} day={day} today={clock.day} tone="warn" />
            <AgreementGroup title="Пора написать" items={nowAgreements} day={day} today={clock.day} />
            <AgreementGroup title="Скоро" items={soonAgreements} day={day} today={clock.day} tone="quiet" />
            {laterAgreements.length > 0 && <Disclosure summary={`Позже: ещё ${laterAgreements.length}`} icon="window" quiet>
              <ul>{laterAgreements.map(agreement => <AgreementRow key={agreement.id} agreement={agreement} day={day} today={clock.day} />)}</ul>
            </Disclosure>}
          </> : <Empty icon="agreement" title="Открытых договорённостей пока нет.">Договорённость появляется после закрытия приёма или из карты клиента.</Empty>}
        </Section>
        {data.appointments.length > 0 && <Section className="order-4" title="День в цифрах" icon="bars">
          <dl className="kpi-row">
            <div><dt>Записей</dt><dd>{data.appointments.length}</dd></div>
            <div><dt>Завершено</dt><dd>{done}</dd></div>
            <div><dt>Долги клиентов дня</dt><dd><Money value={data.appointments
              .reduce((sum, item) => sum + (BigInt(item.balance) < ZERO ? -BigInt(item.balance) : ZERO), ZERO)} /></dd></div>
          </dl>
        </Section>}
      </div>
    </div>
    <div className="dock only-narrow-block">
      <ActionLink href="#quick-appointment" variant="primary" size="lg" icon="plus" block>Записать клиента</ActionLink>
    </div>
  </div>;
}
