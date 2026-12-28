import { initialPhotos } from "../../../../lib/initial-photos";
import { ThumbnailLinks } from "../../../../components/ui/photo-preview";
import styles from "./appointment.module.css";
import { loadCabinetPage } from "../../../../lib/session";
import { bookingTimes } from "../../../../lib/book-appointment";
import { listUsableBatches } from "../../../../features/stock2";
import { can, features } from "../../../../lib/features";
import { BookingDateFields } from "../../booking-date-fields";
import { workHours } from "../../../../features/schedule";
import { endTime } from "../../../../features/schedule/time";
import { messageHref } from "../../../../features/retention/messages";
import { passportChoices } from "../../../../features/services/presets";
import { bookingCatalog } from "../../../../features/services";
import { loadSlot } from "../../../../features/tier/outlet";
import { randomUUID } from "node:crypto";
import { notFound } from "next/navigation";
import { ActionLink, Banner, Disclosure, Icon, PageHeader, Section, Tag } from "../../../../components/ui";
import { MutationForm } from "../../../../components/ui/mutation-form";
import { visitPayments } from "../../../../lib/visit-payments";
import { clientBalance } from "../../../../lib/balances";
import { visitHistory } from "../../../../lib/history";
import type { Photo } from "../../../../lib/photo-metadata";
import { cabinet, dateText, money, paymentMethods, requireId, windowText } from "../../../../lib/practice";
import { setAppointmentStatus } from "../../actions";
import { closeVisit } from "../../visit-actions";
import { VisitDetails } from "../../visit-details";
import { ClearCloseDraft, FinishForm, type BatchChoice } from "../finish-form";
import { PhotoOptions } from "../photo-options";

import { relatedDetails } from "../../../../lib/client-choice";

const ZERO = BigInt(0);

type Appointment = {
  revision: number;
  minutes: number | null; confirmed: boolean; cabinet_id: string; client_id: string; client: string; day: string; time: string; service: string | null; price: string | null;
  contraindications: string; notes: string; visit: string | null; step: number | null; status: "booked" | "cancelled" | "no_show"; today: string; now: string;
  phone: string; channel: string; may_contact: boolean;
};

async function AppointmentPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ close?: string }> }) {
  const id = requireId((await params).id);
  const forceClose = (await searchParams).close === "1";
  const data = await cabinet(async sql => {
    const scheduleOn = await can("schedule", sql);
    const [appointment] = await sql<Appointment[]>`
      select a.schedule_revision as revision, ${scheduleOn ? sql`coalesce(a.duration_minutes, s.minutes, 60)` : sql`null::int`} as minutes,
        ${scheduleOn ? sql`a.confirmed_at is not null` : sql`false`} as confirmed, a.cabinet_id, c.id as client_id,
        c.name as client, c.phone, c.contact_channel as channel, c.contraindications, c.notes, a.scheduled_on::text as day,
        not coalesce(prefs.do_not_contact, false) and coalesce(prefs.snoozed_until <= glow.business_date(), true) as may_contact,
        to_char(a.scheduled_at, 'HH24:MI') as time, s.name as service, coalesce(p.estimate_sum, ${features.plannedPrices.ready ? sql`glow.service_price_on(s.id, least(a.scheduled_on, glow.business_date()))` : sql`s.price_sum`}) as price,
        v.id as visit, p.position as step, a.status, glow.business_date()::text as today, to_char(now() at time zone 'Asia/Tashkent', 'HH24:MI') as now
      from glow.appointments a join glow.clients c on c.id = a.client_id
      left join glow.retention_preferences prefs on prefs.client_id = c.id
      left join glow.plan_steps p on p.id = a.plan_step_id
      left join glow.services s on s.id = coalesce(a.service_id, p.service_id)
      left join glow.visits v on v.appointment_id = a.id where a.id = ${id}`;
    if (!appointment) notFound();
    const [details, history, currentVisits, photos, balance] = await Promise.all([
      relatedDetails(sql, [appointment.client]),
      visitHistory(sql, appointment.client_id, null, appointment.day, 2),
      appointment.visit ? visitHistory(sql, appointment.client_id, appointment.visit) : [],
      sql<Photo[]>`select id, kind, angle, thumb_hash as "thumbHash" from glow.photos
        where appointment_id = ${id} and uploaded_at is not null order by created_at, id`,
      clientBalance(sql, appointment.client_id),
    ]);
    const last = history.find(item => item.id !== appointment.visit);
    const current = currentVisits[0] ?? null;
    const visitDay = appointment.day < appointment.today ? appointment.day : appointment.today;
    const pricedServices = !current && appointment.status === "booked"
      ? (await bookingCatalog(sql, visitDay)).filter(item => item.priced).map(item => item.name.toLowerCase()) : [];
    const batches = current ? [] : await can("stock2", sql) ? await listUsableBatches(sql, visitDay) : await sql<BatchChoice[]>`
      select id, product_id as "productId", name, series, quantity, unit, unit_cost_sum::text as cost from glow.batch_balances
      where quantity > 0 and glow.available_at(id,${visitDay}::date)>0 and expires_on >= ${visitDay}::date order by expires_on, name, series`;
    const [agreement] = current ? await sql<{ note: string; from: string | null; to: string | null }[]>`
      select note, window_from::text as "from", window_to::text as "to" from glow.agreements
      where visit_id = ${current.id} order by id limit 1` : [];
    const receipt = current ? await visitPayments(sql, appointment.client_id, current.id) : null;
    const passports = !current && appointment.status === "booked" && await can("servicePassport", sql)
      ? (await passportChoices(sql, id)).items : [];
    const preset = passports.find(item => item.preset.service === appointment.service)?.preset;
    const norms = Object.fromEntries(passports.flatMap(item => item.product && item.norm && item.preset.service
      ? [[item.preset.service, { product: item.product, milli: item.norm }]] : []));
    const rules = !current && scheduleOn ? await workHours(undefined, undefined, sql) : null;
    const busy = !current && appointment.status === "booked" ? await bookingTimes(sql, appointment.day) : [];
    return { detail: details.get(appointment.client_id), appointment, last, current, photos, balance, batches, agreement, receipt, preset, norms, rules, busy, pricedServices };
  });
  const { appointment, last, current, balance, receipt } = data;
  const future = appointment.day > appointment.today;
  const showFinish = !future || forceClose;
  const reminder = future && !showFinish && !current && appointment.status === "booked" && appointment.may_contact
    ? messageHref({ name: appointment.client, phone: appointment.phone, channel: appointment.channel },
        `${appointment.client}, здравствуйте! Напоминаю о вашей записи ${dateText(appointment.day)} в ${appointment.time}.`)
    : null;
  const slotContext = { date: appointment.day, appointmentId: id, clientId: appointment.client_id,
    visitId: appointment.visit, status: appointment.status };
  const advancedCamera = await can("coursePhotos");
  const photoTools = advancedCamera ? await loadSlot({ name: current ? "appointment" : "appointmentFields", where: key => key === "coursePhotos", context: slotContext }) : undefined;
  const extras = await loadSlot({ name: "appointment", where: key => key !== "schedule" && key !== "coursePhotos", context: slotContext });
  const previous = last && <Section className="prev-visit" title="Прошлый визит" icon="clock" action={<span className="visit-date">{dateText(last.day)}</span>}>
    <VisitDetails visit={last} showDate={false} back={`/cabinet/appointments/${id}`} />
  </Section>;
  const nextVisitDay = data.agreement?.from && data.agreement.from > appointment.today ? data.agreement.from : null;
  const repeatable = current?.services.filter(service => !service.reversed) ?? [];
  const clientPath = `/cabinet/clients/${appointment.client_id}`;
  const advance = BigInt(balance.advance), debt = BigInt(balance.debt);
  const links = await initialPhotos([...data.photos,...(last?.photos ?? []),...(current?.photos ?? [])].map(photo=>photo.id),true);
  return <ThumbnailLinks links={links}><div className={`page ${styles.appointment}`}>
    <PageHeader title={appointment.client} back={`/cabinet?day=${appointment.day}`} backLabel="К расписанию"
      subtitle={<>
        {data.detail && data.detail + " · "}{dateText(appointment.day)} · {appointment.time}
        {appointment.minutes && `–${endTime(appointment.time, appointment.minutes)} · ${appointment.minutes} мин`}
        {appointment.confirmed && !current && " · подтвердила"}
        {(appointment.service || appointment.step) && <span className={styles.details}>
          <span className={styles.separator} aria-hidden="true"> · </span>
          {appointment.service}
          {appointment.step && `${appointment.service ? "\u00a0· " : ""}шаг ${appointment.step} плана`}
        </span>}
      </>}
      actions={<>{await loadSlot({ name: "appointment", where: key => key === "schedule", context: slotContext })}<ActionLink href={clientPath} size="sm" variant="quiet" icon="clients" className="act-compact" aria-label="Карточка клиента">
        <span className="act-label">Карточка клиента</span></ActionLink></>} />
    {!current && extras}
    {appointment.contraindications && !await can("healthForm") && <Banner tone="warn" icon="shield"><strong>Противопоказания.</strong> {appointment.contraindications}</Banner>}
    {current ? <div className="cols cols-flow">
      <div className="col">
        <ClearCloseDraft cabinetId={appointment.cabinet_id} appointmentId={id} />
        <Section className="order-top" title="Приём завершён" icon="success">
          <div className="receipt-hero">
            <span className="ok" aria-hidden="true"><Icon name="check" /></span>
          <p className="receipt-paid" data-testid="received-now">
            {receipt && receipt.paid > ZERO ? <>Получено на приёме <b>{money(receipt.paid)}</b>{receipt.method && receipt.method !== "unspecified" && ` · ${paymentMethods[receipt.method].toLowerCase()}`}</>
              : receipt && receipt.advance > ZERO ? <>Из аванса <b data-testid="from-advance">{money(receipt.advance)}</b></>
              : "Новых платежей на приёме не было"}
          </p>
          </div>
          <VisitDetails visit={current} />
          {receipt && receipt.advance > ZERO && receipt.paid > ZERO &&
            <p className="receipt-paid" data-testid="from-advance">Из аванса <b>{money(receipt.advance)}</b></p>}
          {receipt && receipt.later > ZERO && <p className="receipt-paid">Позже в погашение долга <b>{money(receipt.later)}</b></p>}
          {receipt?.uncertain && <p>В старых записях за этот день порядок операций не указан.
            {receipt.shared > ZERO && <> Поступления без привязки к визиту — {money(receipt.shared)}.</>}</p>}
          {receipt && !receipt.uncertain && receipt.shared > ZERO && <p>Позже в погашение общего долга клиента — {money(receipt.shared)}. У платежа нет разбивки по визитам.</p>}
          <dl className="ledger-sum">
            <div className={advance > ZERO ? "is-advance is-key" : "is-zero is-key"}><dt>Аванс</dt><dd data-testid="remaining-advance">{money(balance.advance)}</dd></div>
            <div className={debt > ZERO ? "is-debt is-key" : "is-zero is-key"}><dt>Долг</dt><dd data-testid="remaining-debt">{money(balance.debt)}</dd></div>
          </dl>
          {appointment.step && <p data-testid="finished-step"><Tag tone="good" icon="check">Шаг {appointment.step} · Сделано</Tag></p>}
          {data.agreement && <Banner tone="accent" icon="agreement">{data.agreement.note} · {windowText(data.agreement.from, data.agreement.to)}</Banner>}
          {debt > ZERO && <ActionLink href={`${clientPath}?pay=1#payment`} variant="secondary" icon="cash" block>Принять оплату долга</ActionLink>}
          <ActionLink href={`/cabinet?client=${appointment.client_id}${nextVisitDay ? "&day="+nextVisitDay : ""}${repeatable.length === 1 ? "&repeat="+repeatable[0].id : ""}#quick-appointment`}
            variant="primary" icon="plus" block>Записать снова</ActionLink>
          <div className="links-row">
            <ActionLink href={`${clientPath}#finances`} size="sm" variant="quiet" icon="finance">Деньги клиента</ActionLink>
            <ActionLink href={`${clientPath}#plans`} size="sm" variant="quiet" icon="plan">План клиента</ActionLink>
            <ActionLink href={`/cabinet?day=${appointment.day}`} size="sm" variant="secondary" icon="today" className="links-main">К расписанию</ActionLink>
          </div>
        </Section>
        {extras}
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
        <MutationForm save={setAppointmentStatus.bind(null, id, appointment.revision, "booked")} submit="Вернуть запись" icon="refresh" done="Запись возвращена"><></></MutationForm>
        <ActionLink href={`/cabinet?day=${appointment.day}`} size="sm" variant="quiet" icon="today">К расписанию</ActionLink>
      </div>
    </Section> : <>
      {!showFinish && <Section title="Будущая запись" icon="today">
        <p className="small muted">{appointment.confirmed ? "Клиент подтвердил запись." : "Запись пока не подтверждена."}</p>
        <div className="links-row">
          <ActionLink href="#move-booking" icon="clock" variant="secondary">Перенести</ActionLink>
          {reminder && <ActionLink href={reminder} icon="send" target="_blank" rel="noreferrer" variant="secondary">Напомнить</ActionLink>}
          <ActionLink href={`/cabinet/appointments/${id}?close=1#finish`} variant="primary" icon="clipboard">Открыть приём</ActionLink>
        </div>
      </Section>}
      {/* Открытый приём: форма на всю ширину; на ноутбуке итог с кнопкой — карточкой справа, под ним прошлый визит. */}
      {showFinish && <div className="links-row">
        <ActionLink size="sm" variant="quiet" href="#move-booking" icon="clock">Перенести</ActionLink>
        <ActionLink size="sm" variant="quiet" href="#cancel-booking" icon="close">Отменить</ActionLink>
      </div>}
      {showFinish && <FinishForm pastDay={appointment.day < appointment.today ? dateText(appointment.day) : undefined} key={appointment.cabinet_id + ":" + id} cabinetId={appointment.cabinet_id} initialPreset={data.preset} norms={data.norms} pricedServices={data.pricedServices} photoTools={photoTools}
        sideTools={await loadSlot({ name: "appointmentFields", where: key => key === "repeatVisit" || key === "timers", context: slotContext })}
        discountField={await loadSlot({ name: "appointmentFields", where: key => key === "discounts", context: slotContext })}
        fields={await loadSlot({ name: "appointmentFields", where: key => !["coursePhotos", "repeatVisit", "timers", "discounts"].includes(key), context: slotContext })} appointmentId={id} requestKey={randomUUID()} save={closeVisit.bind(null, id, appointment.revision, appointment.day, appointment.time, balance.advance, balance.debt)}
        service={appointment.service ?? ""} price={appointment.price ?? ""} batches={[...data.batches]}
        photos={[...data.photos]} advance={money(balance.advance)} advanceValue={balance.advance} debtValue={balance.debt} back={`/cabinet?day=${appointment.day}`}
        early={appointment.day > appointment.today ? dateText(appointment.day) : undefined}
        aside={(previous || appointment.notes) ? <>
          {previous}
          {appointment.notes && <Section title="Заметки о клиенте" icon="edit"><p className="small">{appointment.notes}</p></Section>}
        </> : undefined} />}
      <Disclosure id="move-booking" summary="Перенести запись" icon="clock">
        <BookingDateFields key={appointment.revision} date={appointment.day} start={appointment.time} rules={data.rules}
          minutes={appointment.minutes ?? undefined} move={{ id, revision: appointment.revision, today: appointment.today, now: appointment.now, busy: data.busy }} />
      </Disclosure>
      {/* Отменить или отметить неявку (находки T1 № 8, T3-02): запись остаётся в истории со статусом. */}
      <Disclosure id="cancel-booking" summary="Отменить запись" icon="close" quiet>
        <p className="small muted">Запись уйдёт из расписания дня, но останется в истории клиента. Вернуть можно в любой момент.</p>
        <div className="links-row">
          <MutationForm save={setAppointmentStatus.bind(null, id, appointment.revision, "cancelled")} submit="Отменить запись" icon="close" done="Запись отменена"><></></MutationForm>
          <MutationForm save={setAppointmentStatus.bind(null, id, appointment.revision, "no_show")} submit="Клиент не пришёл" icon="clock" done="Отмечено: не пришла"><></></MutationForm>
        </div>
      </Disclosure>
    </>}
  </div></ThumbnailLinks>;
}

export default loadCabinetPage(AppointmentPage);
