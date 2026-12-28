import { sectionPage } from "../../../lib/section-page";
import { readFields } from "../../../lib/read-fields";
import { inlineChoiceLimit, clientChoices, choiceLabel } from "../../../lib/client-choice";
import { bookingTimes } from "../../../lib/book-appointment";
import { loadCabinetPage } from "../../../lib/session";
import { DaySection } from "./day-section";
import { bookingCatalog } from "../../../features/services";
import navStyles from "../navigation.module.css";
import { can, features } from "../../../lib/features";
import { nextFreeSlot } from "../../../features/schedule/suggestions";
import { reliabilityFlags } from "../../../features/schedule/metrics";
import { workHours } from "../../../features/schedule";
import { bookingConflicts, bookingWarning, defaultDuration, endTime, scheduleFor } from "../../../features/schedule/time";
import { loadSlot } from "../../../features/tier/outlet";
import Link from "next/link";
import { Reveal } from "../../../components/ui/reveal";
import { ActionLink, Disclosure, Empty, Icon, Money, PageHeader, Section, Tag } from "../../../components/ui";
import { ProfileButton } from "../../../components/ui/profile-menu";
import { businessClock, cabinet, dateText, identifier, validDay, windowText } from "../../../lib/practice";
import { quickAppointment, resolveAgreement } from "../actions";
import { WeekStrip } from "../week-strip";
import { QuickAppointment } from "../quick-appointment";
import { DayJump } from "../day-jump";
import { ExpiryReminder } from "../../../features/tier/subscription";
import { firstSteps } from "../../../lib/first-steps";
import { PREF, readPrefs } from "../../../lib/prefs";
import { totalsFor } from "../../../lib/balances";
import { FirstStepsCard, FirstStepsLine } from "../first-steps-card";

type Appointment = {
  id: string; client_id: string; name: string; time: string; service: string | null; minutes: number | null; confirmed: boolean;
  visit_id: string | null; balance: string; price: string | null; status: "booked" | "cancelled" | "no_show";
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
      <p><Link prefetch={false} href={`/cabinet/clients/${agreement.client_id}#agreements`}>{agreement.name}</Link> · {agreement.note}</p>
      <small className="agree-window"><Icon name="window" />{windowText(agreement.from, agreement.to)}</small>
    </div>
    <form action={resolveAgreement.bind(null, agreement.id, day)} className="agree-act">
      <button className="icon-btn" aria-label="Отметить выполненным" title="Отметить выполненным"><Icon name="check" /></button>
    </form>
  </li>;
}

function AgreementGroup({ title, items, total, day, today, tone }: { title: string; items: Agreement[]; total: number; day: string; today: string; tone?: string }) {
  if (!items.length) return null;
  // Счётчик показывает всю группу, включая строки под раскрытием.
  return <div className="agree-group" data-tone={tone}>
    <h3>{title}<span className="count" aria-hidden="true">{total}</span></h3>
    <ul className="enter-list">{items.map(agreement => <AgreementRow key={agreement.id} agreement={agreement} day={day} today={today} />)}</ul>
  </div>;
}

const hourLabel = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:00`;

// Без графика (новый кабинет) время новой записи по умолчанию — ближайшие ровные 15 минут, не позже 23:45.
// С графиком — первое свободное рабочее окно (F, находка тестировщиков: ночное время давало предупреждение).
const nextSlot = (time: string) => {
  const [hours, minutes] = time.split(":").map(Number);
  const total = Math.min(23 * 60 + 45, Math.ceil((hours * 60 + minutes) / 15) * 15);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
};

async function TodayPage({ searchParams }: { searchParams: Promise<{ day?: string; client?: string; repeat?: string; steps?: string; time?: string; minutes?: string; view?: string }> }) {
  const { day: requested, client: preset, repeat, steps: askSteps, time: requestedTime, minutes: requestedMinutes, view: requestedView } = await searchParams;
  const data = await cabinet(async sql => {
    const [prefs, clock, archive, scheduleOn, withReliability, dayPlan] = await Promise.all([
      readPrefs(sql), businessClock(sql), can("growthTools", sql), can("schedule", sql), can("clientReliability", sql), can("dayplan", sql),
    ]);
    const financesSeen = prefs.get(PREF.financesSeen) === "1";
    const stepsHidden = prefs.get(PREF.stepsHidden) === "1";
    const rules = scheduleOn ? await workHours(undefined, undefined, sql) : null;
    const duration = scheduleOn ? sql`coalesce(a.duration_minutes, a.service_minutes, 60)` : sql`a.service_minutes`;
    const day = typeof requested === "string" && validDay(requested) ? requested : clock.day;
    const explicitTime = scheduleOn && typeof requestedTime === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(requestedTime) ? requestedTime : null;
    const minutes = scheduleOn && typeof requestedMinutes === "string" && /^[1-9]\d{0,2}$/.test(requestedMinutes) ? Number(requestedMinutes) : 0;
    // Bind a repeat to a non-reversed charge for this client in the active cabinet.
    const [prior] = typeof preset==="string" && identifier(preset) && typeof repeat==="string" && identifier(repeat)
      ? await sql<{id:string;minutes:number|null;time:string|null;step:string|null;position:number|null}[]>`
          select s.id,s.minutes,next_step.id as step,next_step.position,to_char(a.scheduled_at,'HH24:MI') as time from glow.charges c join glow.services s on s.id=c.service_id
          join glow.visits v on v.id=c.visit_id
          left join glow.appointments a on a.id=v.appointment_id
          left join glow.plan_steps prev on prev.id=a.plan_step_id
          left join glow.plans plan on plan.id=prev.plan_id and plan.status='active'
          left join glow.plan_steps next_step on next_step.plan_id=plan.id and next_step.position=prev.position+1
            and next_step.status='agreed' and next_step.service_id=c.service_id and next_step.client_id=c.client_id
          where c.id=${repeat} and v.client_id=${preset} and c.reversal_of is null
            and not exists(select from glow.charges r where r.reversal_of=c.id)` : [];
    const bookingMinutes = minutes > 0 && minutes <= 720 ? minutes : undefined;
    const slotMinutes = bookingMinutes ?? prior?.minutes ?? defaultDuration;
    const startDay = day < clock.day ? clock.day : day;
    const next = !explicitTime && rules ? await nextFreeSlot(sql, startDay, slotMinutes, rules, clock.day) : null;
    const bookingDay = explicitTime ? day : next?.date ?? day;
    const hasHours = !!rules && (rules.weekly.some(row => row.from && row.to) || rules.exceptions.some(row => row.kind === "hours"));
    const bookingTime = explicitTime ?? next?.time ?? (hasHours ? "" : nextSlot(clock.time));
    const monday = addDays(day, -((new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7));
    const steps = await firstSteps(sql, financesSeen);
    const guide = !stepsHidden || askSteps === "1";
    const [open] = !guide || steps.visit ? [] : await sql<{ id: string }[]>`
      select a.id from glow.appointments a where a.status = 'booked' and not exists (select from glow.visits v where v.appointment_id = a.id)
      order by (a.scheduled_on < ${clock.day}::date), abs(a.scheduled_on - ${clock.day}::date), a.scheduled_at, a.id limit 1`;
    const [recent] = guide && steps.visit && !steps.agreement ? await sql<{ client_id: string }[]>`
      select v.client_id from glow.visits v join glow.clients c on c.id=v.client_id
      left join glow.appointments a on a.id=v.appointment_id
      where c.archived_at is null order by v.visited_on desc, a.scheduled_at desc nulls last, v.id limit 1` : [];
    return readFields({
      agreementClient: recent?.client_id,
      clock, day, monday, bookingDay, bookingTime, bookingMinutes, priorId:prior?.id, repeatStep:prior?.step && prior.position ? {id:prior.step,position:prior.position} : undefined, repeatTime:explicitTime ? null : prior?.time, slotMinutes, free: next && await can("scheduleGaps",sql) ? next : null, dayPlan, steps, stepsHidden, rules, openAppointment: open ? `/cabinet/appointments/${open.id}` : null,
      clients: clientChoices(sql, archive),
      money: totalsFor(sql, null, day, day),
      services: bookingCatalog(sql),
      reliability: withReliability ? reliabilityFlags(sql).then(rows => [...rows]) : [],
      busy: bookingTimes(sql, bookingDay),
      week: sql<{ day: string; count: number }[]>`
        select day::text,count(*)::int as count from glow.scheduled_rows(${monday},${addDays(monday,6)})
        where status='booked' group by day`,
      appointments: sql<Appointment[]>`
        select a.id, a.client_id, a.client_name as name, to_char(a.scheduled_at, 'HH24:MI') as time,
          -- У завершённой записи — услуга визита (находка T1 № 15), иначе — записанная.
          coalesce((select s2.name from glow.charges ch2 join glow.services s2 on s2.id = ch2.service_id
            where ch2.visit_id = a.visit_id and ch2.reversal_of is null order by ch2.id limit 1), a.service_name, plan_service.name) as service,
          ${duration} as minutes, ${scheduleOn ? sql`a.confirmed_at is not null` : sql`false`} as confirmed,
          ${features.plannedPrices.ready ? sql`case when a.visit_id is null then coalesce(step.estimate_sum, glow.service_price_on(coalesce(a.service_id,step.service_id),a.scheduled_on))
            else (select sum(actual.amount_sum) from glow.charges actual where actual.visit_id = a.visit_id) end`
            : sql`coalesce(step.estimate_sum,a.price_sum,plan_service.price_sum)`}::text as price, a.status,
          a.visit_id as visit_id,
          (select coalesce(sum(case when p.kind = 'receipt' then p.amount_sum else -p.amount_sum end), 0)
             from glow.payments p where p.client_id = a.client_id)
          - (select coalesce(sum(ch.amount_sum), 0) from glow.charges ch where ch.client_id = a.client_id) as balance
        from glow.scheduled_rows(${day},${day}) a
        join glow.appointments booking on booking.id=a.id
        left join glow.plan_steps step on step.id=booking.plan_step_id
        left join glow.services plan_service on plan_service.id=step.service_id
        order by a.scheduled_at,a.created_at`,
      agreements: sql<Agreement[]>`
        select a.id, a.client_id, c.name, case when a.note in ('Написать о следующей процедуре', 'Написать о следующей процедуре через 2 недели',
            'Написать о следующей процедуре через 3–4 недели') then coalesce(
          (select serv.name from glow.charges ch join glow.services serv on serv.id = ch.service_id
           where ch.visit_id = a.visit_id and ch.reversal_of is null
             and not exists(select from glow.charges rev where rev.reversal_of = ch.id)
           order by ch.id limit 1), 'Следующая процедура') else a.note end as note, a.window_from::text as "from", a.window_to::text as "to"
        from glow.agreements a join glow.clients c on c.id = a.client_id
        where a.resolved_on is null ${archive ? sql`and c.archived_at is null` : sql``} order by a.window_from nulls last, a.created_on, a.id`,
    });
  });
  const { clock, day, bookingDay, bookingMinutes, repeatTime } = data;
  // При записи на конкретный будущий день сначала пробуем прежний час.
  // Явное время, ограничения графика и занятые интервалы имеют приоритет.
  const repeatMinutes = data.rules ? data.slotMinutes : defaultDuration;
  const keepTime = repeatTime && bookingDay === day && day > clock.day
    && minutesOf(repeatTime) + repeatMinutes <= 1440
    && (!data.rules || !bookingWarning(day,repeatTime,repeatMinutes,data.rules))
    && !bookingConflicts(day,repeatTime,repeatMinutes,data.busy).length;
  const bookingTime = keepTime ? repeatTime : data.bookingTime;
  const view = data.rules && (requestedView === "week" || requestedView === "month") ? requestedView : "day";
  const names = new Map(data.clients.map(item => [item.id, choiceLabel(item)]));
  for (const item of data.agreements) item.name = names.get(item.client_id) ?? item.name;
  const all = data.appointments.map(item => ({ ...item, name: names.get(item.client_id) ?? item.name }));
  // Отменённые и неявки — отдельно внизу: не занимают время дня и не считаются в «Завершено N из M».
  const dropped = all.filter(item => item.status !== "booked");
  Object.assign(data, { appointments: all.filter(item => item.status === "booked") });
  const isToday = day === clock.day;
  const counts = new Map(data.week.map(item => [item.day, item.count]));
  const done = data.appointments.filter(item => item.visit_id).length;
  const hasDayPlan = view === "day" && data.dayPlan;
  const openBookings = data.appointments.filter(item => !item.visit_id);
  const pending = openBookings.reduce((sum, item) => sum + BigInt(item.price ?? 0), ZERO);
  const unknown = openBookings.filter(item => item.price === null).length;
  const planned = BigInt(data.money.revenue) + pending;
  const balances = new Map(data.appointments.map(item => [item.client_id, BigInt(item.balance)]));
  const dayDebt = [...balances.values()].reduce((sum, balance) => balance < ZERO ? sum - balance : sum, ZERO);
  const now = minutesOf(clock.time);
  const dueAgreements = data.agreements.filter(item => !item.from || item.from <= clock.day);
  const lateAgreements = dueAgreements.filter(item => item.to !== null && item.to < clock.day);
  const nowAgreements = dueAgreements.filter(item => !(item.to !== null && item.to < clock.day));
  const upcoming = data.agreements.filter(item => item.from && item.from > clock.day);
  // Просроченные всегда идут первыми, полное количество видно в заголовке.
  const orderedAgreements = [...lateAgreements, ...nowAgreements, ...upcoming];
  const shown = new Set(orderedAgreements.slice(0, 3).map(item => item.id));
  // «Ещё» делится на тех, кому уже пора, и тех, у кого окно впереди: иначе «8» в заголовке спорит с «ещё 31» (P1, A-074).
  const restDue = [...lateAgreements, ...nowAgreements].filter(item => !shown.has(item.id));
  const restSoon = upcoming.filter(item => !shown.has(item.id));
  // Текущая запись и следующая за ней выделяются; завершённые — тише.
  const states = data.appointments.map(item => {
    const start = minutesOf(item.time);
    return item.visit_id ? "done" : isToday && now >= start && now < start + (item.minutes ?? 60) ? "now" : "ahead";
  });
  const nextIndex = isToday ? data.appointments.findIndex((item, index) => states[index] === "ahead" && minutesOf(item.time) >= now) : -1;
  const spans = data.appointments.map((item, index) => ({ start: minutesOf(item.time), end: minutesOf(item.time) + (item.minutes ?? 60), state: index === nextIndex ? "next" : states[index], name: item.name }));
  // Пересечения (находка U № 5): записи, идущие одновременно, раскладываются по дорожкам и помечаются.
  const lanes: number[] = [];
  const laneOf = spans.map(span => { let lane = lanes.findIndex(end => end <= span.start); if (lane < 0) lane = lanes.length; lanes[lane] = span.end; return lane; });
  // Пересечение важно только для ещё не завершённых записей (находка T3-20).
  const overlapping = spans.map((span, index) => span.state !== "done" && spans.some((other, j) => j !== index && other.state !== "done" && other.start < span.end && span.start < other.end));
  const laneCount = Math.max(1, lanes.length);
  const scaleFrom = Math.min(9 * 60, ...spans.map(span => Math.floor(span.start / 60) * 60));
  const scaleTo = Math.max(20 * 60, ...spans.map(span => Math.ceil(span.end / 60) * 60));
  const at = (minutes: number) => `${((minutes - scaleFrom) / (scaleTo - scaleFrom)) * 100}%`;

  const appointments = data.appointments.length ? <>
    {spans.length > 1 && <div className="day-scale" aria-hidden="true">
      <div className="day-scale-track" style={laneCount > 1 ? { height: 14 + laneCount * 12 } : undefined}>
        {Array.from({ length: (scaleTo - scaleFrom) / 60 + 1 }, (_, index) => scaleFrom + index * 60).map(minutes =>
          <span key={minutes} className="day-tick" style={{ left: at(minutes) }}>{(minutes - scaleFrom) % 120 === 0 ? hourLabel(minutes) : ""}</span>)}
        {spans.map((span, index) => <i key={index} className="day-slot" data-state={span.state} data-overlap={overlapping[index] ? "" : undefined}
          style={{ left: at(span.start), width: `calc(${at(span.end)} - ${at(span.start)} - 2px)`,
            top: `calc(4px + ${laneOf[index]} * (100% - 8px) / ${laneCount})`, bottom: "auto", height: `calc((100% - 8px) / ${laneCount} - ${laneCount > 1 ? 2 : 0}px)` }}
          title={overlapping[index] ? `${span.name} — пересекается с другой записью` : span.name} />)}
        {isToday && now >= scaleFrom && now <= scaleTo && <b className="day-now" style={{ left: at(now) }} />}
      </div>
    </div>}
    <ul className="appts enter-list">{data.appointments.map((appointment, index) => {
      const state = index === nextIndex ? "next" : states[index];
      const balance = BigInt(appointment.balance);
      const previewId="preview-"+appointment.id;
      return <li key={appointment.id} className={navStyles.appointmentRow}>
        <Link prefetch={false} className="appt" data-state={state} href={`/cabinet/appointments/${appointment.id}`}
          aria-label={`${appointment.time} · ${appointment.name}`}
          aria-description={[appointment.service, appointment.price && `${BigInt(appointment.price).toLocaleString("ru-RU")} сум`,
            state === "done" ? "Завершён" : state === "now" ? "Сейчас" : state === "next" ? "Следующая" : "Записан",
            overlapping[index] && "Пересечение по времени", balance < ZERO && `Долг ${(-balance).toLocaleString("ru-RU")} сум`].filter(Boolean).join(", ")}>
          <span className="appt-time"><b>{appointment.time}</b>{appointment.minutes && <small>{data.rules ? `до ${endTime(appointment.time, appointment.minutes)}` : `${appointment.minutes} мин`}</small>}</span>
          <span className="appt-who"><b>{appointment.name}</b><small>{appointment.service ?? "Услуга не указана"}{appointment.confirmed && !appointment.visit_id && " · подтвердила"}</small>
            {overlapping[index] && <small className={`appt-clash ${navStyles.clash}`}>пересекается по времени</small>}</span>
          <span className="appt-money" data-has-price={appointment.price !== null ? "" : undefined}>
            {appointment.price && <b>{BigInt(appointment.price).toLocaleString("ru-RU")} <i>сум</i></b>}
            <small data-tone={balance < ZERO ? "bad" : balance > ZERO ? "accent" : undefined}>
              {balance < ZERO ? `долг ${(-balance).toLocaleString("ru-RU")}` : balance > ZERO ? `аванс ${balance.toLocaleString("ru-RU")}` : state === "done" ? "оплачено" : "без аванса"}
            </small>
          </span>
          <span className="appt-end" data-owing={state === "done" && balance < ZERO || undefined}>
            {state === "done" && balance < ZERO && <span className="appt-due">Долг {(-balance).toLocaleString("ru-RU")}</span>}
            {state === "done" ? <Tag tone="good" icon="check">Завершён</Tag> :
              state === "now" ? <Tag tone="accent" now>Сейчас</Tag> :
              state === "next" ? <Tag tone="accent">Следующая</Tag> :
              balance < ZERO ? <Tag tone="bad">Долг {(-balance).toLocaleString("ru-RU")}</Tag> :
              balance > ZERO ? <Tag tone="accent">Аванс {balance.toLocaleString("ru-RU")}</Tag> :
              <Tag>Записан</Tag>}
          </span>
        </Link>
        <button className={navStyles.showPreview} type="button" popoverTarget={previewId}
          title="Детали записи" aria-label={`Детали записи · ${appointment.name} · ${appointment.time}`}><Icon name="more"/></button>
        <aside className={navStyles.preview} id={previewId} popover="auto" aria-label="Детали записи">
          <header><span>{dateText(day)} · {appointment.time}{appointment.minutes && `–${endTime(appointment.time,appointment.minutes)}`}</span>
            <button type="button" className="icon-btn" aria-label="Закрыть детали" popoverTarget={previewId} popoverTargetAction="hide"><Icon name="close"/></button>
          </header>
          <h2>{appointment.name}</h2>
          <p>{appointment.service || "Без услуги"}</p>
          <dl>
            <div><dt>Статус</dt><dd>{appointment.visit_id?"Завершён":appointment.confirmed?"Подтверждён":"Записан"}</dd></div>
            <div><dt>Цена услуги</dt><dd>{appointment.price===null?"Не указана":BigInt(appointment.price).toLocaleString("ru-RU")+" сум"}</dd></div>
            <div><dt>{balance<ZERO?"Долг":balance>ZERO?"Аванс":"Баланс"}</dt>
              <dd data-result={balance<ZERO?"loss":undefined}>{(balance<ZERO?-balance:balance).toLocaleString("ru-RU")} сум</dd></div>
          </dl>
          <Link className="btn btn-primary" href={`/cabinet/appointments/${appointment.id}`} prefetch={false}>Открыть приём</Link>
          <Link className="btn" href={`/cabinet/clients/${appointment.client_id}`} prefetch={false}>Карточка клиента</Link>
          {!appointment.visit_id && <Link className="btn btn-quiet" href={`/cabinet/appointments/${appointment.id}#move-booking`} prefetch={false}>Перенести запись</Link>}
        </aside>
      </li>;
    })}</ul>
  </> : data.steps.client ? <Empty icon="today" title="На этот день записей пока нет.">Нажмите «Записать клиента» — запись появится в списке по времени.</Empty>
    : <p className="small muted">Здесь появятся записи в порядке приёма.</p>;
  const workLeft = data.steps.done < data.steps.total;
  // На первом запуске лента ведёт к приёму. В рабочий день расписание важнее.
  const working = data.steps.visit && openBookings.length > 0;
  const showSteps = (view === "day" && isToday && workLeft && !data.stepsHidden && !working) || askSteps === "1";
  const stepsLine = view === "day" && isToday && !showSteps && workLeft;

  // Панель дня имеет собственную сетку. Карточки ниже всегда занимают
  // положенную им ширину, даже если уведомления или график отключены.
  const inToolbar = (key: Parameters<typeof can>[0]) => key === "schedule" || key === "notifications";
  const [toolbar, content] = await Promise.all([
    view === "day" ? loadSlot({ name: "today", context: { date: day, view }, where: inToolbar }) : null,
    loadSlot({ name: "today", context: { date: day, view }, where: key => view !== "day" || !inToolbar(key) }),
  ]);

  return <div className="page agenda">
    <Reveal />
    <PageHeader title={isToday ? "Сегодня" : "Расписание"} subtitle={!isToday && data.rules && view === "day"
      ? <span className={navStyles.otherDay}>{longDate(day)}
          <Link href="/cabinet" prefetch={false} aria-label="Вернуться к сегодняшнему дню">Сегодня</Link>
        </span>
      : longDate(day)}
      actions={<>
        <ActionLink href="#quick-appointment" variant="primary" size="sm" icon="plus" aria-label="Записать клиента"
          className={data.rules ? undefined : "only-wide"}><span>Записать<span className={navStyles.bookingWord}> клиента</span></span></ActionLink>
        <ProfileButton place="head" />
      </>}>
      {view === "day" && <><WeekStrip day={day} today={clock.day}>
        {weekdays.map((label, index) => {
          const date = addDays(data.monday, index);
          const count = counts.get(date) ?? 0;
          return <Link prefetch={false} key={date} href={date === clock.day ? "/cabinet" : `/cabinet?day=${date}`}
            data-off={data.rules && scheduleFor(date, data.rules).off ? "" : undefined}
            aria-current={date === day ? "date" : undefined} data-today={date === clock.day ? "" : undefined}
            aria-label={`${dateText(date)}, записей: ${count}`}>
            <small>{label}</small><b>{Number(date.slice(8))}</b>
            <span className="week-count" aria-hidden="true">{count || "–"}</span>
          </Link>;
        })}
      </WeekStrip>
      <div className={`week-nav ${navStyles.weekNav} ${data.rules ? navStyles.alternateDate : ""}`}>
        <Link prefetch={false} className="icon-btn" href={`/cabinet?day=${addDays(day, -7)}`} aria-label="Прошлая неделя"><Icon name="chevron-left" /></Link>
        <Link prefetch={false} className="icon-btn" href={`/cabinet?day=${addDays(day, 7)}`} aria-label="Следующая неделя"><Icon name="chevron-right" /></Link>
        <DayJump day={day} />
        {!isToday && <Link prefetch={false} className="link-quiet" href="/cabinet">К сегодняшнему дню</Link>}
      </div></>}
    </PageHeader>
    <div className="agenda-controls">
    {toolbar && <div className="agenda-toolbar">{toolbar}</div>}
    {view==="day" && isToday && data.steps.visit && <section className={`${navStyles.brief} day-brief`} aria-label="Сводка дня">
      <a href="#day-bookings"><span>Ещё приёмов</span><b>{openBookings.length}</b></a>
      <a href="#agreements"><span>Написать</span><b>{dueAgreements.length}</b></a>
      {data.free && <Link prefetch={false} href="#quick-appointment" aria-label={`Свободное окно · ${dateText(bookingDay)} ${bookingTime}`}>
        <span>{bookingDay===day?"Свободно":dateText(bookingDay)}</span><b>{bookingTime}<Icon name="arrow-up-right" /></b>
      </Link>}
    </section>}
    </div>
    {isToday && view === "day" && await ExpiryReminder()}
    {showSteps && <FirstStepsCard steps={data.steps} appointmentHref={data.openAppointment} agreementClient={data.agreementClient} importing={await can("growthStart")} />}
    {content}

    {view === "day" && (data.appointments.length > 0 || BigInt(data.money.revenue) !== ZERO ||
        BigInt(data.money.receipts) !== ZERO || BigInt(data.money.refunds) !== ZERO) &&
      <Section id="day-counter" className={navStyles.dayMoney} title="Деньги за день"
        description={unknown ? `В план не входят записи без цены: ${unknown}.` : undefined}>
        <dl>
          <div><dt>{BigInt(data.money.refunds) !== ZERO ? "Получено за вычетом возвратов" : "Получено"}</dt><dd><Money value={data.money.cash} /></dd></div>
          <div><dt>Выручка</dt><dd><Money value={data.money.revenue} /></dd></div>
          <div><dt>План дня</dt><dd><Money value={planned} /></dd></div>
          {dayDebt > ZERO && <div><dt>Долги клиентов дня</dt><dd><Money value={dayDebt} /></dd></div>}
        </dl>
      </Section>}

    {stepsLine && <FirstStepsLine steps={data.steps} />}
    {view === "day" && <div className="cols cols-flow">
      <div className="col">
        <DaySection id="day-bookings"
          title={`Записи · ${dateText(day)}`} count={data.appointments.length}
          description={data.appointments.length ? `Завершено ${done} из ${data.appointments.length}` : undefined}>
          {appointments}
          {dropped.length > 0 && <ul className="list appts-dropped" aria-label="Отменённые записи">{dropped.map(item => <li key={item.id}>
            <Link prefetch={false} className="lrow" href={`/cabinet/appointments/${item.id}`}>
              <span className="lrow-main"><span className="lrow-title">{item.time} · {item.name}</span><span className="lrow-sub">{item.service ?? "Услуга не указана"}</span></span>
              <span className="lrow-end"><Tag tone="outline">{item.status === "cancelled" ? "Отменена" : "Не пришла"}</Tag><Icon name="chevron-right" className="lrow-chev" /></span>
            </Link></li>)}</ul>}
        </DaySection>
      </div>
      <div className="col col-sticky">
        {/* Здесь только договорённости с приёмов. «Кому написать» — общий список поводов в «Вернуть»: одно имя — одно число (A-074). */}
        <DaySection collapsedSummary={hasDayPlan && isToday && dueAgreements.length > 0 ? `Договорённости · ${dueAgreements.length}` : undefined}
          className="order-2" title="Договорённости" id="agreements" icon="agreement" count={dueAgreements.length || undefined}
          description={data.agreements.length ? (dueAgreements.length
            ? `Пора написать ${dueAgreements.length}${lateAgreements.length ? ` · срок прошёл у ${lateAgreements.length}` : ""}${upcoming.length ? ` · скоро ${upcoming.length}` : ""}`
            : `Сейчас писать некому · скоро ${upcoming.length}`) : undefined}>
          {data.agreements.length ? <>
            <AgreementGroup title="Срок прошёл" items={lateAgreements.filter(item => shown.has(item.id))} total={lateAgreements.length} day={day} today={clock.day} tone="warn" />
            <AgreementGroup title="Пора написать" items={nowAgreements.filter(item => shown.has(item.id))} total={nowAgreements.length} day={day} today={clock.day} />
            <AgreementGroup title="Скоро" items={upcoming.filter(item => shown.has(item.id))} total={upcoming.length} day={day} today={clock.day} tone="quiet" />
            {restDue.length > 0 && <Disclosure summary={`Ещё пора написать · ${restDue.length}`} icon="agreement" quiet>
              <ul>{restDue.map(agreement => <AgreementRow key={agreement.id} agreement={agreement} day={day} today={clock.day} />)}</ul>
            </Disclosure>}
            {restSoon.length > 0 && <Disclosure summary={`Будущие договорённости · ещё ${restSoon.length}`} icon="window" quiet>
              <ul>{restSoon.map(agreement => <AgreementRow key={agreement.id} agreement={agreement} day={day} today={clock.day} />)}</ul>
            </Disclosure>}
          </> : <Empty icon="agreement" title="Открытых договорённостей пока нет.">Сюда попадают клиенты, которым пора напомнить о процедуре. Договорённость создаётся при закрытии приёма.</Empty>}
        </DaySection>
      </div>
    </div>}
    {await loadSlot({ name: "todayEnd", context: { date: day } })}
    <QuickAppointment repeatStep={data.repeatStep} sameTime={!!keepTime} repeatService={data.services.find(s=>s.id===data.priorId)?.name}
      key={`${day}-${bookingTime}-${bookingMinutes ?? ""}-${preset ?? ""}-${data.priorId ?? ""}`} suggestedMinutes={bookingMinutes} save={quickAppointment} clients={data.clients.length>inlineChoiceLimit ? null : [...data.clients]} services={[...data.services]} rules={data.rules}
      day={bookingDay} time={bookingTime} client={data.clients.some(item => item.id === preset) ? preset : undefined}
      stamp={`${day}:${data.appointments.length}`} busy={[...data.busy]} today={clock.day} now={clock.time} reliability={data.reliability} />
    {!data.rules && <div className="dock only-narrow-block">
      <ActionLink href="#quick-appointment" variant="primary" size="lg" icon="plus" block>Записать клиента</ActionLink>
    </div>}
  </div>;
}

export default sectionPage("today", loadCabinetPage(TodayPage));
