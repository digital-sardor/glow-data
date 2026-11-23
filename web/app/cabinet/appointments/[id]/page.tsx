import { bookingTimes } from "../../../../lib/book-appointment";
import { listUsableBatches } from "../../../../features/stock2";
import { can, features } from "../../../../lib/features";
import { BookingDateFields } from "../../booking-date-fields";
import { workHours } from "../../../../features/schedule";
import { endTime } from "../../../../features/schedule/time";
import { getAppointmentPreset } from "../../../../features/services/presets";
import { FeatureSlot } from "../../../../features/tier/outlet";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { ActionLink, Banner, Disclosure, Icon, PageHeader, Section, Tag } from "../../../../components/ui";
import { MutationForm } from "../../../../components/ui/mutation-form";
import { clientBalance } from "../../../../lib/balances";
import { visitHistory } from "../../../../lib/history";
import type { Photo } from "../../../../lib/photo-metadata";
import { cabinet, dateText, money, paymentMethods, requireId, windowText } from "../../../../lib/practice";
import { reschedule, setAppointmentStatus } from "../../actions";
import { closeVisit } from "../../visit-actions";
import { VisitDetails } from "../../visit-details";
import { ClearCloseDraft, FinishForm, type BatchChoice } from "../finish-form";
import { PhotoOptions } from "../photo-options";

const ZERO = BigInt(0);

type Appointment = {
  minutes: number | null; confirmed: boolean; client_id: string; client: string; day: string; time: string; service: string | null; price: string | null;
  contraindications: string; notes: string; visit: string | null; step: number | null; status: "booked" | "cancelled" | "no_show"; today: string;
};

export default async function AppointmentPage({ params }: { params: Promise<{ id: string }> }) {
  const id = requireId((await params).id);
  const data = await cabinet(async sql => {
    const scheduleOn = await can("schedule", sql);
    const [appointment] = await sql<Appointment[]>`
      select ${scheduleOn ? sql`coalesce(a.duration_minutes, s.minutes, 60)` : sql`null::int`} as minutes,
        ${scheduleOn ? sql`a.confirmed_at is not null` : sql`false`} as confirmed, c.id as client_id, c.name as client, c.contraindications, c.notes, a.scheduled_on::text as day,
        to_char(a.scheduled_at, 'HH24:MI') as time, s.name as service, coalesce(p.estimate_sum, ${features.plannedPrices.ready ? sql`glow.service_price_on(s.id, least(a.scheduled_on, glow.business_date()))` : sql`s.price_sum`}) as price,
        v.id as visit, p.position as step, a.status, glow.business_date()::text as today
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
    const visitDay = appointment.day < appointment.today ? appointment.day : appointment.today;
    const batches = current ? [] : await can("stock2", sql) ? await listUsableBatches(sql, visitDay) : await sql<BatchChoice[]>`
      select id, name, series, quantity, unit, unit_cost_sum::text as cost from glow.batch_balances
      where quantity > 0 and expires_on >= glow.business_date() order by expires_on, name, series`;
    const [agreement] = current ? await sql<{ note: string; from: string | null; to: string | null }[]>`
      select note, window_from::text as "from", window_to::text as "to" from glow.agreements
      where visit_id = ${current.id} order by id limit 1` : [];
    // Чек: сколько получено на самом приёме и каким способом (только чтение — записи платежей не меняются).
    const [paid] = current ? await sql<{ amount: string; method: keyof typeof paymentMethods | null }[]>`
      select sum(p.amount_sum)::text as amount, min(p.method::text) as method from glow.payments p
      where p.visit_id = ${current.id} and p.kind = 'receipt' and p.reversal_of is null
        and not exists (select from glow.payments r where r.reversal_of = p.id)` : [];
    const preset = !current && appointment.status === "booked" ? await getAppointmentPreset(sql, id) : undefined;
    const rules = !current && scheduleOn ? await workHours(undefined, undefined, sql) : null;
    const busy = !current && scheduleOn && appointment.status === "booked" ? await bookingTimes(sql, appointment.day) : [];
    return { appointment, last, current, photos, balance, batches, agreement, paid, preset, rules, busy };
  });
  const { appointment, last, current, balance } = data;
  const slotContext = { date: appointment.day, appointmentId: id, clientId: appointment.client_id,
    visitId: appointment.visit, status: appointment.status };
  const advancedCamera = await can("coursePhotos");
  const photoTools = advancedCamera ? <FeatureSlot name={current ? "appointment" : "appointmentFields"} where={key => key === "coursePhotos"} context={slotContext} /> : undefined;
  const previous = last && <Section className="prev-visit" title="Прошлый визит" icon="clock">
    <VisitDetails visit={last} back={`/cabinet/appointments/${id}`} />
  </Section>;
  const clientPath = `/cabinet/clients/${appointment.client_id}`;
  const advance = BigInt(balance.advance), debt = BigInt(balance.debt);
  return <div className="page">
    <PageHeader title={appointment.client} back={`/cabinet?day=${appointment.day}`} backLabel="К расписанию"
      subtitle={<>{dateText(appointment.day)} · {appointment.time}{appointment.minutes && `–${endTime(appointment.time, appointment.minutes)} · ${appointment.minutes} мин`}{appointment.confirmed && !current && " · подтвердила"}{appointment.service && ` · ${appointment.service}`}{appointment.step && ` · шаг ${appointment.step} плана`}</>}
      actions={<><FeatureSlot name="appointment" where={key => key === "schedule"} context={slotContext} /><ActionLink href={clientPath} size="sm" variant="quiet" icon="clients" className="act-compact" aria-label="Карточка клиента">
        <span className="act-label">Карточка клиента</span></ActionLink></>} />
    <FeatureSlot name="appointment" where={key => key !== "schedule" && key !== "coursePhotos"} context={slotContext} />
    {appointment.contraindications && !await can("healthForm") && <Banner tone="warn" icon="shield"><strong>Противопоказания.</strong> {appointment.contraindications}</Banner>}
    {current ? <div className="cols cols-flow">
      <div className="col">
        <ClearCloseDraft appointmentId={id} />
        <Section className="order-top" title="Приём завершён" icon="success">
          <div className="receipt-hero">
            <span className="ok" aria-hidden="true"><Icon name="check" /></span>
          <p className="receipt-paid" data-testid="received-now">
            {data.paid?.amount ? <>Получено сейчас <b>{money(data.paid.amount)}</b>{data.paid.method && data.paid.method !== "unspecified" && ` · ${paymentMethods[data.paid.method].toLowerCase()}`}</>
              : "На приёме оплата не принималась"}
          </p>
          </div>
          <VisitDetails visit={current} />
          {/* Сколько ушло из аванса (находка T3-08): аванс до приёма = нынешний баланс − оплата + стоимость. */}
          {(() => {
            const charge = current.services.filter(line => !line.reversed).reduce((all, line) => all + BigInt(line.amount), ZERO);
            const paid = BigInt(data.paid?.amount ?? 0);
            const before = BigInt(balance.advance) - BigInt(balance.debt) - paid + charge;
            const used = before > ZERO && charge > paid ? (before < charge - paid ? before : charge - paid) : ZERO;
            return used > ZERO ? <p className="receipt-paid" data-testid="from-advance">Из аванса <b>{money(used.toString())}</b></p> : null;
          })()}
          <dl className="ledger-sum">
            <div className={advance > ZERO ? "is-advance is-key" : "is-zero is-key"}><dt>Аванс</dt><dd data-testid="remaining-advance">{money(balance.advance)}</dd></div>
            <div className={debt > ZERO ? "is-debt is-key" : "is-zero is-key"}><dt>Долг</dt><dd data-testid="remaining-debt">{money(balance.debt)}</dd></div>
          </dl>
          {appointment.step && <p data-testid="finished-step"><Tag tone="good" icon="check">Шаг {appointment.step} · Сделано</Tag></p>}
          {data.agreement && <Banner tone="accent" icon="agreement">{data.agreement.note} · {windowText(data.agreement.from, data.agreement.to)}</Banner>}
          {debt > ZERO && <ActionLink href={`${clientPath}?pay=1#payment`} variant="secondary" icon="cash" block>Принять оплату долга</ActionLink>}
          <div className="links-row">
            <ActionLink href={`${clientPath}#finances`} size="sm" variant="quiet" icon="finance">Деньги клиента</ActionLink>
            <ActionLink href={`${clientPath}#plans`} size="sm" variant="quiet" icon="plan">План клиента</ActionLink>
            <ActionLink href={`/cabinet?day=${appointment.day}`} size="sm" variant="secondary" icon="today">К расписанию</ActionLink>
          </div>
        </Section>
        <Disclosure summary="Добавить фото после приёма" icon="camera">
          <PhotoOptions advanced={photoTools} appointmentId={id} initial="after" initialPhotos={[]} />
        </Disclosure>
      </div>
      <div className="col col-sticky">
        {previous}
        {appointment.notes && <Section title="Заметки о клиенте" icon="edit"><p className="small">{appointment.notes}</p></Section>}
      </div>
    </div> : appointment.status !== "booked" ? <Section title={appointment.status === "cancelled" ? "Запись отменена" : "Клиент не пришёл"} icon="clock">
      <p className="small muted">Запись осталась в истории клиента со статусом «{appointment.status === "cancelled" ? "Отменена" : "Не пришла"}». В расписании дня она стоит отдельно и не занимает время.</p>
      <div className="links-row">
        <MutationForm save={setAppointmentStatus.bind(null, id, "booked")} submit="Вернуть запись" icon="refresh" done="Запись возвращена"><></></MutationForm>
        <ActionLink href={`/cabinet?day=${appointment.day}`} size="sm" variant="quiet" icon="today">К расписанию</ActionLink>
      </div>
    </Section> : <>
      {/* Открытый приём: форма на всю ширину; на ноутбуке итог с кнопкой — карточкой справа, под ним прошлый визит. */}
      <FinishForm initialPreset={data.preset} photoTools={photoTools}
        sideTools={<FeatureSlot name="appointmentFields" where={key => key === "repeatVisit" || key === "timers"} context={slotContext} />}
        fields={<FeatureSlot name="appointmentFields" where={key => !["coursePhotos", "repeatVisit", "timers"].includes(key)} context={slotContext} />} appointmentId={id} requestKey={randomUUID()} save={closeVisit.bind(null, id)}
        service={appointment.service ?? ""} price={appointment.price ?? ""} batches={[...data.batches]}
        photos={[...data.photos]} advance={money(balance.advance)} advanceValue={balance.advance} back={`/cabinet?day=${appointment.day}`}
        early={appointment.day > appointment.today ? dateText(appointment.day) : undefined}
        aside={(previous || appointment.notes) ? <>
          {previous}
          {appointment.notes && <Section title="Заметки о клиенте" icon="edit"><p className="small">{appointment.notes}</p></Section>}
        </> : undefined} />
      <Disclosure summary="Перенести запись" icon="clock">
        <MutationForm save={reschedule.bind(null, id)} submit="Перенести">
          <BookingDateFields date={appointment.day} start={appointment.time} rules={data.rules}
            minutes={appointment.minutes ?? undefined} move={{ id, busy: data.busy }} />
        </MutationForm>
      </Disclosure>
      {/* Отменить или отметить неявку (находки T1 № 8, T3-02): запись остаётся в истории со статусом. */}
      <Disclosure summary="Отменить запись" icon="close" quiet>
        <p className="small muted">Запись уйдёт из расписания дня, но останется в истории клиента. Вернуть можно в любой момент.</p>
        <div className="links-row">
          <MutationForm save={setAppointmentStatus.bind(null, id, "cancelled")} submit="Отменить запись" icon="close" done="Запись отменена"><></></MutationForm>
          <MutationForm save={setAppointmentStatus.bind(null, id, "no_show")} submit="Клиент не пришёл" icon="clock" done="Отмечено: не пришла"><></></MutationForm>
        </div>
      </Disclosure>
    </>}
  </div>;
}
