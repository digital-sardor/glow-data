import { clientVersion } from "../../../../lib/edit-version";
import { Sparkline } from "../../../../components/ui/charts";
import { readFields } from "../../../../lib/read-fields";
import { loadCabinetPage } from "../../../../lib/session";
import { readHealth } from "../../../../features/medical/health-data";
import styles from "./client-tools.module.css";
import { loadClientArchive } from "../../../../features/growth/archive-control";
import { currentCabinetPolicy } from "../../../../lib/admin-cabinet";
import { can } from "../../../../lib/features";
import { workHours } from "../../../../features/schedule";
import { reliability } from "../../../../features/schedule/metrics";
import { loadSlot, hasVisibleSlot } from "../../../../features/tier/outlet";
import "../../../../components/clients/clients.css";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { ActionLink, Avatar, Banner, Disclosure, Empty, Field, Icon, Input, Money, PageHeader, Row, Section } from "../../../../components/ui";
import { MutationForm } from "../../../../components/ui/mutation-form";
import { Tabs } from "../../../../components/ui/tabs";
import { Term } from "../../../../components/ui/term";
import { OnceHint } from "../../../../components/ui/once-hint";
import { ClientProfileFields } from "../../../../components/clients/fields";
import { BeforeAfter, NoteActions, ShowMore, TimelineFilter, type PhotoPair, type TimelineKind } from "../../../../components/clients/card-parts";
import { ContactLinks, StatusPill } from "../../../../components/clients/workspace";
import { agoText, daysText, fullSum, inText, plural, rhythmText, telHref } from "../../../../components/clients/format";
const yearsText = (n: number) => `${n} ${plural(n, "год", "года", "лет")}`;
import { clientBalance } from "../../../../lib/balances";
import { cabinetTags, channelLabels, clientNotes, clientSummaries, statusHints } from "../../../../lib/clients";
import { visitHistory } from "../../../../lib/history";
import { clientEntries } from "../../../../lib/ledger-history";
import type { Photo } from "../../../../lib/photo-metadata";
import { plansFor, stepLabels } from "../../../../lib/plans";
import { businessClock, cabinet, dateText, money, paymentMethods, requireId, windowText } from "../../../../lib/practice";
import { addAgreement } from "../../actions";
import { ClientPlans } from "../../client-plans";
import { ClientBalance } from "../../client-balance";
import { PhotoLinks, VisitDetails } from "../../visit-details";
import { reopenAgreement, addClientNote, deleteClientNote, pinClientNote, saveClientProfile } from "../actions";

const ZERO = BigInt(0);
const timelineIcon = (kind: TimelineKind) => ({ visit: "sparkle", appointment: "today", money: "cash", agreement: "agreement", note: "edit", photo: "image" } as const)[kind];

function AdvanceBar({ cash, revenue, advance }: { cash: string; revenue: string; advance: string }) {
  const paid = BigInt(cash), used = BigInt(revenue) < paid ? BigInt(revenue) : paid;
  const share = (value: bigint) => `${Number((value * BigInt(1000)) / paid) / 10}%`;
  return <div className="adv-bar">
    <div className="bal-bar" aria-hidden="true">
      {used > ZERO && <i className="used" style={{ width: share(used) }} />}
      {BigInt(advance) > ZERO && <i className="left" style={{ width: share(BigInt(advance)) }} />}
    </div>
    <small>Осталось <b>{money(BigInt(advance))}</b> · на услуги ушло {money(used)} из внесённых {money(paid)}</small>
  </div>;
}

const birthdayText = (birthday: string) => dateText("2000" + birthday.slice(4)).replace(/\s2000$/, "");
const age = (birthday: string, today: string) => {
  let years = Number(today.slice(0, 4)) - Number(birthday.slice(0, 4));
  if (today.slice(5) < birthday.slice(5)) years -= 1;
  return years;
};
const addDays = (day: string, n: number) => { const date = new Date(day + "T00:00:00Z"); date.setUTCDate(date.getUTCDate() + n); return date.toISOString().slice(0, 10); };

type Focus = { tone: "bad" | "warn" | "accent" | "good" | "quiet"; icon: Parameters<typeof Icon>[0]["name"]; text: ReactNode; action?: ReactNode };
type Item = { key: string; kind: TimelineKind; day: string; node: ReactNode };

async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const pay = (await searchParams).pay === "1";
  const id = requireId((await params).id);
  const data = await cabinet(async sql => {
    const clock = await businessClock(sql);
    const [summary] = await clientSummaries(sql, clock.day, id);
    if (!summary) notFound();
    const [health, schedule, withReliability] = await Promise.all([
      can("healthForm", sql), can("schedule", sql), can("clientReliability", sql),
    ]);
    return readFields({
      clock, summary, allergies: health ? readHealth(sql, id).then(row => row?.allergies) : null,
      rules: schedule ? workHours(undefined, undefined, sql) : null,
      tags: cabinetTags(sql),
      notes: clientNotes(sql, id),
      plans: plansFor(sql, id),
      reliability: withReliability ? reliability(sql, id) : null,
      balance: clientBalance(sql, id),
      refundable: sql`select glow.refundable_sum(${id}) as amount`.then(([row]) => Number(row.amount)),
      entries: clientEntries(sql, id),
      history: visitHistory(sql, id),
      unlinkedPhotos: sql<(Photo & { day: string })[]>`
        select id, kind, angle, thumb_hash as "thumbHash", (created_at at time zone 'Asia/Tashkent')::date::text as day from glow.photos where client_id = ${id}
          and visit_id is null and appointment_id is null and uploaded_at is not null order by created_at`,
      appointments: sql<{ id: string; day: string; time: string; service: string | null; visit: string | null; status: string }[]>`
        select a.id, a.scheduled_on::text as day, to_char(a.scheduled_at, 'HH24:MI') as time, s.name as service, v.id as visit, a.status
        from glow.appointments a left join glow.services s on a.service_id = s.id
        left join glow.visits v on v.appointment_id = a.id
        where a.client_id = ${id} order by a.scheduled_on desc, a.scheduled_at desc`,
      agreements: sql<{ id: string; note: string; from: string | null; to: string | null; done: boolean; created: string; resolved: string | null }[]>`
        select id, note, window_from::text as "from", window_to::text as "to", resolved_on is not null as done,
          created_on::text as created, resolved_on::text as resolved
        from glow.agreements where client_id = ${id} order by created_on desc, id`,
    });
  });

  const c = data.summary;
  const today = data.clock.day;
  const back = `/cabinet/clients/${id}`;
  const open = data.agreements.filter(agreement => !agreement.done);
  const advance = BigInt(data.balance.advance), debt = BigInt(data.balance.debt);
  const photos = [...data.history.flatMap(visit => visit.photos), ...data.unlinkedPhotos];
  const upcoming = data.appointments.filter(appointment => !appointment.visit && appointment.status === "booked" && appointment.day >= today).reverse();
  const next = upcoming[0];
  const appointmentToday = upcoming.find(appointment => appointment.day === today);
  const activePlan = data.plans.find(plan => plan.status === "active");
  const nextStep = activePlan?.steps.find(step => ["proposed", "agreed", "booked", "postponed"].includes(step.status));
  const progress = activePlan && {
    done: activePlan.steps.filter(step => step.status === "done").length,
    total: activePlan.steps.filter(step => step.status !== "declined").length,
  };
  const pinned = data.notes.filter(note => note.pinned);
  const expected = c.last && c.interval ? addDays(c.last, c.interval) : null;

  // Пары «до и после»: из каждого визита — фото до и после одного ракурса. Несовпадающие кадры остаются в галерее.
  const pairs: PhotoPair[] = data.history.flatMap(visit => {
    const before = visit.photos.filter(photo => photo.kind === "before");
    const after = visit.photos.filter(photo => photo.kind === "after");
    return before.flatMap(b => {
      const a = after.find(photo => photo.angle === b.angle);
      return a ? [{ day: visit.day, service: visit.services[0]?.name ?? null, before: b, after: a }] : [];
    });
  });

  /* ---------- «Сейчас важно»: подсказки по данным, самое срочное сверху ---------- */
  const focus: Focus[] = [];
  if (debt > ZERO) focus.push({ tone: "bad", icon: "debt", text: <>Долг <b>{money(debt)}</b>. Клиент заплатил меньше стоимости услуг.</>,
    action: !appointmentToday && <ActionLink href={`${back}?pay=1#payment`} size="sm" variant="primary" icon="cash">Принять оплату</ActionLink> });
  if (next) focus.push({ tone: "accent", icon: "today", text: <>Запись <b>{dateText(next.day)}, {next.time}</b>{next.service ? ` · ${next.service}` : ""} — {inText(Math.round((Date.parse(next.day) - Date.parse(today)) / 86_400_000))}.{c.lastService ? ` Прошлый раз: ${c.lastService}.` : ""}</>,
    action: <ActionLink href={`/cabinet/appointments/${next.id}`} size="sm" variant="quiet" icon="arrow-right">Открыть запись</ActionLink> });
  if (c.status === "due" || c.status === "lost") focus.push({ tone: "warn", icon: "bell",
    text: <>{c.status === "due" ? "Пора написать." : "Давно без визита."} Последний визит {agoText(c.daysSince)}{c.interval ? `, обычно приходит раз в ${daysText(c.interval)}` : ""}. Записи нет.</>,
    action: c.phone ? <ContactLinks phone={c.phone} channel={c.channel} /> : undefined });
  if (activePlan && nextStep && progress) focus.push({ tone: "accent", icon: "course",
    text: <><strong>{activePlan.name}: сделано {progress.done} из {progress.total}</strong>
      <span className="course-steps" aria-hidden="true">{progress.total <= 16
        ? Array.from({ length: progress.total }, (_, i) => <i key={i} data-done={i < progress.done || undefined} />)
        : <progress max={progress.total} value={progress.done} />}</span>
      Следующий шаг — {stepLabels[nextStep.status].toLowerCase()}{nextStep.from ? `, ${windowText(nextStep.from, nextStep.to)}` : ""}.</>,
    action: <ActionLink href="#plans" size="sm" variant="quiet" icon="plan">План</ActionLink> });
  const dueAgreement = open.filter(agreement => !agreement.from || agreement.from <= addDays(today, 7))
    .sort((a, b) => (a.to ?? "9999-12-31").localeCompare(b.to ?? "9999-12-31"))[0];
  if (dueAgreement) focus.splice(debt > ZERO ? 1 : 0, 0,{ tone: dueAgreement.to && dueAgreement.to < today ? "bad" : "warn", icon: "agreement",
    text: <>Договорились «{dueAgreement.note}»{(dueAgreement.from || dueAgreement.to) && ` · ${windowText(dueAgreement.from, dueAgreement.to)}`}{dueAgreement.to && dueAgreement.to < today ? ", срок прошёл" : ""}.</> });
  if (c.birthdayIn !== null && c.birthdayIn <= 14 && c.birthday) focus.push({ tone: "accent", icon: "sparkle",
    text: <>День рождения {c.birthdayIn === 0 ? "сегодня" : `${birthdayText(c.birthday)}, ${inText(c.birthdayIn)}`}.</> });
  if (!c.phone) focus.push({ tone: "quiet", icon: "phone", text: <>Телефона нет — добавьте его в блоке «О клиенте», чтобы связаться в один тап.</> });
  if (!focus.length) focus.push({ tone: "good", icon: "check", text: <>Всё спокойно: долгов нет{expected ? `, следующий визит по ритму клиента — около ${dateText(expected)}` : ""}.</> });

  /* ---------- единая лента ---------- */
  const historyCharges = new Set(data.history.flatMap(visit => visit.services.map(line => line.id)));
  const items: Item[] = [
    ...data.history.map(visit => ({ key: "v" + visit.id, kind: "visit" as const, day: visit.day,
      node: <VisitDetails visit={visit} back={`${back}#history`} /> })),
    ...upcoming.map(appointment => ({ key: "a" + appointment.id, kind: "appointment" as const, day: appointment.day,
      node: <Link prefetch={false} className="cl-tl-link" href={`/cabinet/appointments/${appointment.id}`}><b><span className="cl-tl-date">{dateText(appointment.day)} · </span>{appointment.time}</b>
        <span>Запись впереди{appointment.service ? ` · ${appointment.service}` : ""}</span></Link> })),
    ...data.entries.filter(entry => entry.ledger === "payments" || !historyCharges.has(entry.id)).map(entry => ({
      key: "m" + entry.id, kind: "money" as const, day: entry.day,
      node: <div className="cl-tl-money">
        <b className="cl-tl-date">{dateText(entry.day)}</b>
        <span>{entry.kind === "receipt" ? (entry.reversal ? "Отмена возврата" : "Оплата") : entry.kind === "refund" ? (entry.reversal ? "Отмена оплаты" : "Возврат") : entry.reversal ? "Отмена начисления" : "Начисление"}
          {entry.method ? ` · ${paymentMethods[entry.method]}` : ""}{entry.note ? ` · ${entry.note}` : ""}</span>
        <Money value={entry.kind === "refund" ? -BigInt(entry.amount) : BigInt(entry.amount)} signed={entry.kind === "receipt"} />
      </div> })),
    ...data.agreements.map(agreement => ({ key: "g" + agreement.id, kind: "agreement" as const, day: agreement.created,
      node: <div className="cl-tl-text"><b><span className="cl-tl-date">{dateText(agreement.created)} · </span>договорились</b><span>{agreement.note}</span>
        <small>{windowText(agreement.from, agreement.to)}{agreement.done ? ` · выполнено${agreement.resolved ? " " + dateText(agreement.resolved) : ""}` : " · ждёт"}</small></div> })),
    ...data.notes.map(note => ({ key: "n" + note.id, kind: "note" as const, day: note.at,
      node: <div className="cl-tl-text"><b><span className="cl-tl-date">{dateText(note.at)} · </span>заметка{note.pinned ? " · закреплена" : ""}</b><span>{note.body}</span></div> })),
    ...(data.unlinkedPhotos.length ? [{ key: "photos", kind: "photo" as const, day: data.unlinkedPhotos[0].day,
      node: <div className="cl-tl-text"><b>Фото без визита</b><PhotoLinks photos={data.unlinkedPhotos} back={`${back}#history`} /></div> }] : []),
  ].sort((a, b) => b.day.localeCompare(a.day) || a.key.localeCompare(b.key));
  const counts = items.reduce<Partial<Record<TimelineKind, number>>>((acc, item) => ({ ...acc, [item.kind]: (acc[item.kind] ?? 0) + 1 }), {});
  const thisYear = today.slice(0, 4);
  const years = [...new Set(items.map(item => item.day.slice(0, 4)))];
  const timelineList = (rows: Item[]) => <ol className="cl-tl">{rows.map((item, i) => <li key={item.key} className="cl-tl-item" data-kind={item.kind}
    data-day-start={i > 0 && rows[i - 1].day.slice(0, 10) !== item.day.slice(0, 10) ? "" : undefined}
    data-same-day={i > 0 && rows[i - 1].day.slice(0, 10) === item.day.slice(0, 10) ? "" : undefined}>
    <span className="cl-tl-dot" aria-hidden="true"><Icon name={timelineIcon(item.kind)} /></span>
    <div className="cl-tl-body">{item.node}</div>
  </li>)}</ol>;

  /* ---------- главные числа ---------- */
  const numbers: { label: string; value: ReactNode; note?: string }[] = [
    { label: "Выручка всего", value: Number(c.revenue) ? fullSum(Number(c.revenue)) : "—" },
    { label: "Визитов", value: c.visits || "—", note: data.appointments.length > c.visits ? `записей всего ${data.appointments.length}` : undefined },
    // Есть запись — она уже первой строкой в «Сейчас важно» с кнопкой «Открыть запись»; плитка её повторяла (круг 8, K).
    ...(next ? [] : [{ label: "Следующий визит", value: expected ? `≈ ${dateText(expected)}` : "—", note: expected ? "по ритму, записи нет" : undefined }]),
    { label: "Средний чек", value: c.avgCheck ? fullSum(c.avgCheck) : "—" },
    // «Последний визит» плиткой повторял строку ритма в шапке («последний визит 14 дней назад», круг 9, K).
  ];

  const r = data.reliability;
  const missedLine = r && r.percent !== null && r.missed + r.late > 0 ? [
    r.missed ? `${r.missed} ${plural(r.missed, "неявка", "неявки", "неявок")}` : "",
    r.late ? `${r.late} ${plural(r.late, "поздняя отмена", "поздние отмены", "поздних отмен")}` : "",
  ].filter(Boolean).join(" и ") + ` из ${r.attended + r.missed + r.late} ${plural(r.attended + r.missed + r.late, "записи", "записей", "записей")}` : null;
  const archive = await can("growthTools");
  const nextForArchive = upcoming.find(appointment => appointment.day > today || appointment.time >= data.clock.time);
  const policy = await currentCabinetPolicy();
  const toolContext = { date: data.clock.day, clientId: id };
  const isCare = (key: Parameters<typeof can>[0]) =>
    key === "healthForm" || key === "coursePhotos" || key === "procedurePassport" || key === "courses" || key === "waitlist";
  const isReminder = (key: Parameters<typeof can>[0]) => key !== "referrals" && !isCare(key);
  const tools = (archive || hasVisibleSlot("client", policy)) ? <div className={`${styles.tools} list client-tools`}>
    {hasVisibleSlot("client", policy, isCare) && <Disclosure summary="Здоровье и курс" icon="shield" open>
      {await loadSlot({ name: "client", where: isCare, context: toolContext })}
    </Disclosure>}
    {hasVisibleSlot("client", policy, isReminder) && <Disclosure summary="Напоминания" icon="bell" open>
      {await loadSlot({ name: "client", where: isReminder, context: toolContext })}
    </Disclosure>}
    {archive && await loadClientArchive({ clientId: id, nextVisit: nextForArchive ? `${dateText(nextForArchive.day)} в ${nextForArchive.time}` : null })}
  </div> : undefined;
  const visitMonths = Array.from({ length: 6 }, (_, index) => {
    const month = new Date(today.slice(0, 7) + "-01");
    month.setUTCMonth(month.getUTCMonth() - 5 + index);
    return data.history.filter(visit => visit.day.startsWith(month.toISOString().slice(0, 7))).length;
  });
  const nextIn = next ? Math.max(0, Math.round((Date.parse(next.day) - Date.parse(today)) / 86400000)) : null;
  return <div className="page cl-card">
    <div className="cl-hero"><PageHeader title={c.name} back="/cabinet/clients" backLabel="К списку клиентов"
      portrait={<span className="cl-header-portrait"><Avatar name={c.name} size="lg" photoId={c.avatarPhoto} thumbHash={c.avatarHash} /></span>}
      subtitle={[c.phone, c.detail?.match(/Карта .+$/)?.[0], c.source].filter(Boolean).join(" · ") || undefined}
      actions={<>
        {c.phone && <ActionLink href={telHref(c.phone)} size="sm" variant="quiet" icon="phone" className="act-compact" aria-label="Позвонить"><span className="act-label">Позвонить</span></ActionLink>}
        {appointmentToday && <ActionLink href={`/cabinet/appointments/${appointmentToday.id}`} size="sm" variant="primary" icon="arrow-right">Открыть приём</ActionLink>}
        <ActionLink href={`/cabinet?client=${id}#quick-appointment`} size="sm" variant={appointmentToday || debt > ZERO ? "secondary" : "primary"} icon="plus">Записать</ActionLink>
      </>}>
      <div className="cl-card-meta">
        <StatusPill status={c.status} />
        {advance === ZERO && debt === ZERO && <span className="cl-muted">Аванса и долга нет</span>}
        <span className="cl-muted cl-card-rhythm" title={statusHints[c.status]}>{rhythmText(c.interval, c.daysSince)}</span>
        {/* Pro «Надёжность клиентки» (K, 24.11): одна строка в шапке и только когда есть что сказать — неявки или поздние отмены. */}
        {missedLine && <span className="cl-muted cl-card-reliability" data-testid="client-reliability"><Icon name="info" />{missedLine}</span>}
        {c.tags.map(tag => <Link prefetch={false} key={tag} className="cl-tag" href={`/cabinet/clients?tag=${encodeURIComponent(tag)}`}><Icon name="tag" />{tag}</Link>)}
      </div>
    </PageHeader></div>
    {(c.contraindications || data.allergies) && <Banner tone="warn" icon="shield">
      {c.contraindications && <div><strong>Противопоказания.</strong> {c.contraindications}</div>}
      {data.allergies && <div><strong>Аллергии.</strong> {data.allergies}</div>}
    </Banner>}

    <Tabs deferInactive label="Разделы карточки клиента" footer={tools} collapseFooterOn="plan" tabs={[
      { id: "overview", label: "Обзор", anchors: ["notes", "agreements", "profile", "client-referrals"] },
      { id: "history", label: "История", count: items.length, anchors: ["appointments"] },
      { id: "plan", label: "План", count: data.plans.length, anchors: ["plans"] },
      { id: "photos", label: "Фото", count: photos.length },
      { id: "money", label: "Расчёты", anchors: ["finances", "payment", "client-ledger"] },
    ]}>
      {/* ---------- Обзор ---------- */}
      <div className="cl-overview">
        <div className="col">
          <section className="card cl-focus" aria-labelledby="focus-title">
            <h2 id="focus-title"><Icon name="bell" />Сейчас важно</h2>
            <ul>{focus.map((item, index) => <li key={index} data-tone={item.tone}>
              <span className="cl-focus-icon"><Icon name={item.icon} /></span>
              <div><p>{item.text}</p>{item.action && <div className="cl-focus-action">{item.action}</div>}</div>
            </li>)}</ul>
          </section>

          {/* Долг уже стоит строкой с действием в «Сейчас важно» — здесь только аванс (V-014). */}
          {advance > ZERO && <section className="card client-summary" aria-label="Аванс">
            <div className="client-money">
              {advance > ZERO && <div className="is-advance">
                <span><Term name="advance">Аванс</Term></span><b data-testid="card-advance">{money(data.balance.advance)}</b>
                {advance > ZERO ? <AdvanceBar cash={data.balance.cash} revenue={data.balance.revenue} advance={data.balance.advance} />
                  : null}
              </div>}

            </div>
          </section>}



          {pairs.length > 0 && <Section title="До и после" icon="compare" className="cl-photo-hero" description="Тяните шторку или выберите другой визит.">
                  <BeforeAfter pairs={pairs.slice(0, 8)} />
                </Section>}

          <dl className="cl-numbers" aria-label="Главные числа клиента">
            {numbers.map(item => <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd>{item.note && <small>{item.note}</small>}
              {item.label === "Визитов" && visitMonths.some(Boolean) && <Sparkline values={visitMonths} color="var(--s1)" label="Визиты за шесть месяцев" partial />}
            </div>)}
            {next && <div><dt>Следующий визит</dt>
              <dd className="client-next"><span className="client-next-ring" aria-hidden="true" />{nextIn === 0 ? "Сегодня" : `Через ${daysText(nextIn ?? 0)}`}</dd>
              <small>{dateText(next.day)} · {next.time}</small>
            </div>}
          </dl>

          {/* На телефоне — один последний приём и ссылка на «Историю» (длина «Обзора», замечание оркестратора); на ноутбуке — три. */}
          <Section title="Последние приёмы" icon="sparkle" count={data.history.length || undefined} className={data.history.length > 3 ? "cl-recent cl-recent-many" : "cl-recent"}
            action={data.history.length > 1 ? <a className="cl-link" href="#history">Вся история</a> : undefined}>
            {data.history.length ? <ol className="cl-tl">{data.history.slice(0, 3).map(visit => <li key={visit.id} className="cl-tl-item" data-kind="visit">
              <span className="cl-tl-dot" aria-hidden="true"><Icon name="sparkle" /></span>
              <div className="cl-tl-body"><VisitDetails visit={visit} back={back} /></div>
            </li>)}</ol> : <Empty icon="sparkle" title="Завершённых процедур пока нет.">Процедура появится здесь после закрытия приёма.</Empty>}
          </Section>
        </div>

        <div className="col">
          <Section title="Заметки о клиенте" id="notes" icon="edit" count={data.notes.length || undefined}
            description={pinned.length ? "Закреплённые — сверху и в быстром просмотре списка." : undefined}>
            {data.notes.length > 0 && <ul className="cl-notes"><ShowMore first={3} more="Ещё">{data.notes.map(note => <li key={note.id} data-pinned={note.pinned || undefined}>
              <p>{note.pinned && <Icon name="lock" label="Закреплена" />}{note.body}</p>
              <small>{dateText(note.at)}</small>
              <NoteActions pinned={note.pinned} pin={pinClientNote.bind(null, id, note.id, !note.pinned)} remove={deleteClientNote.bind(null, id, note.id)} />
            </li>)}</ShowMore></ul>}
            <Disclosure summary="Заметка" icon="plus" quiet>
              <MutationForm guardChanges save={addClientNote.bind(null, id)} submit="Сохранить заметку" done="Заметка сохранена">
                <Field label="Текст заметки"><textarea name="body" maxLength={1000} required placeholder="Что важно помнить о клиенте" /></Field>
                <label className="cl-checkline"><input type="checkbox" name="pinned" /> Закрепить сверху</label>
              </MutationForm>
            </Disclosure>
          </Section>

          <Section title="Договорённости" id="agreements" icon="agreement"
            description={data.agreements.length ? `Открыто: ${open.length}${data.agreements.length > open.length ? ` · выполнено: ${data.agreements.length - open.length}` : ""}` : undefined}>
            {open.length > 0 && <ul className="cl-agrees"><ShowMore first={3} more="Ещё">{open.map(agreement => <li key={agreement.id} className="agree agree-compact" data-state={agreement.done ? "done" : "due"}>
              <div className="agree-body">
                <p>{agreement.note}</p>
                <small className="agree-window"><Icon name={agreement.done ? "check" : "window"} />{windowText(agreement.from, agreement.to)}{agreement.done && " · выполнено"}</small>
              </div>
            </li>)}</ShowMore></ul>}
            {data.agreements.length > open.length && <Disclosure summary={`Выполненные · ${data.agreements.length - open.length}`}>
              <ul className="cl-agrees">{data.agreements.filter(agreement => agreement.done).map(agreement => <li key={agreement.id} className="agree agree-compact" data-state="done">
                <div className="agree-body">
                  <p>{agreement.note}</p>
                  <small className="agree-window"><Icon name="check" />{windowText(agreement.from, agreement.to)} · выполнено</small>
              <MutationForm save={reopenAgreement.bind(null, id, agreement.id)} submit="Вернуть в открытые"><></></MutationForm>
                </div>
              </li>)}</ul>
            </Disclosure>}
            <Disclosure summary="Новая договорённость" icon="plus" open={data.agreements.length === 0}>
              <MutationForm save={addAgreement.bind(null, id)} submit="Добавить договорённость">
                <Field label="О чём договорились"><textarea name="note" maxLength={1000} required /></Field>
                <Row><Input type="date" label="С" name="from" /><Input type="date" label="По" name="to" /></Row>
              </MutationForm>
            </Disclosure>
          </Section>

          {/* «О клиенте» на телефоне свёрнуто: первые экраны «Обзора» отвечают «кто это и что важно сейчас».
              На ноутбуке раскрыто всегда (::details-content), заголовок-переключатель не виден. */}
          <details className="card client-summary cl-profile cl-collapse" id="profile" open={!c.phone || undefined}>
            <summary aria-labelledby="profile-title"><h2 id="profile-title"><Icon name="clients" />О клиенте</h2>
              <span className="cl-collapse-note">{[c.birthday && "день рождения", c.source && "источник", c.services.length && "услуги"].filter(Boolean).join(", ") || "телефон и источник"}</span>
              <Icon name="chevron-down" /></summary>
            <dl className="cl-props">
              <div><dt>Телефон</dt><dd>{c.phone || <span className="cl-muted">не указан</span>}</dd></div>
              <div><dt>Удобнее</dt><dd>{channelLabels[c.channel]}</dd></div>
              <div><dt>День рождения</dt><dd>{c.birthday ? <>{birthdayText(c.birthday)}{Number(c.birthday.slice(0, 4)) > 1900 && <span className="cl-muted"> · {yearsText(age(c.birthday, today))}</span>}</> : <span className="cl-muted">не указан</span>}</dd></div>
              <div><dt>Источник</dt><dd>{c.source || <span className="cl-muted">не указан</span>}</dd></div>
              {c.created && <div><dt>В базе с</dt><dd>{dateText(c.created)}</dd></div>}
              <div><dt>Услуги</dt><dd>{c.services.length ? c.services.join(", ") : <span className="cl-muted">пока нет</span>}</dd></div>
            </dl>
            {c.phone && <ContactLinks phone={c.phone} channel={c.channel} />}
            {await loadSlot({ name: "client", where: key => key === "referrals", context: { date: data.clock.day, clientId: id } })}
            {c.notes && <p className="client-notes"><Icon name="edit" />{c.notes}</p>}
            <Disclosure summary="Редактировать карточку" icon="edit" quiet>
              <MutationForm key={clientVersion(c)} guardChanges save={saveClientProfile.bind(null, id, clientVersion(c))} submit="Сохранить карточку" variant="primary">
                <ClientProfileFields client={{ ...c, channel: c.channel }} tags={data.tags} />
              </MutationForm>
            </Disclosure>
          </details>
        </div>
      </div>

      {/* ---------- История: единая лента ---------- */}
      <div className="stack cl-history">
        {items.length ? <TimelineFilter counts={counts}>
          {years.map(year => {
            const rows = items.filter(item => item.day.startsWith(year));
            return year === thisYear || years.length === 1
              ? <div key={year} className="cl-tl-year"><h3>{year}</h3>{timelineList(rows)}</div>
              : <Disclosure key={year} summary={`${year} · ${rows.length} ${rows.length % 10 === 1 && rows.length % 100 !== 11 ? "событие" : [2, 3, 4].includes(rows.length % 10) && ![12, 13, 14].includes(rows.length % 100) ? "события" : "событий"}`} icon="clock" quiet>
                {timelineList(rows)}
              </Disclosure>;
          })}
        </TimelineFilter> : <Empty icon="sparkle" title="Истории пока нет.">Здесь появятся приёмы, оплаты, договорённости и заметки.</Empty>}
        <Section title="Записи" id="appointments" icon="today" count={data.appointments.length}>
          {data.appointments.length ? <ul className="list"><ShowMore first={5} more="Ещё">{data.appointments.map(appointment => <li key={appointment.id}>
            <Link prefetch={false} className="lrow" href={`/cabinet/appointments/${appointment.id}`}>
              <span className="lrow-main">
                <span className="lrow-title">{dateText(appointment.day)} · {appointment.time}</span>
                <span className="lrow-sub">{appointment.service ?? "Услуга не указана"}</span>
              </span>
              <span className="lrow-end">{appointment.visit ? <span className="tag tag-good has-icon"><Icon name="check" />Завершён</span> :
                appointment.status !== "booked" ? <span className="tag tag-outline">{appointment.status === "cancelled" ? "Отменена" : "Не пришла"}</span> :
                appointment.day >= today ? <span className="tag tag-accent">Впереди</span> : <span className="tag tag-warn">Не закрыт</span>}
                <Icon name="chevron-right" className="lrow-chev" /></span>
            </Link>
          </li>)}</ShowMore></ul> : <Empty icon="today" title="Записей пока нет.">Кнопка «Записать» вверху или запись из плана.</Empty>}
        </Section>
      </div>

      {/* ---------- План ---------- */}
      <div className="stack">
        <ClientPlans clientId={id} plans={[...data.plans]} clock={data.clock} rules={data.rules} courseBooking={await can("courseBooking")} />
      </div>

      {/* ---------- Фото ---------- */}
      <div className="stack">
        {pairs.length > 0 && <Section title="Сравнить до и после" icon="compare" description="Тяните шторку или смотрите снимки рядом.">
          <BeforeAfter pairs={pairs} />
        </Section>}
        <Section title="Все фото" icon="image" count={photos.length}
          description={photos.length ? "По визитам, новые сверху. Ракурс подписан на фото." : undefined}>
          {photos.length ? <div className="cl-photo-days">
            {data.history.filter(visit => visit.photos.length).map(visit => <div key={visit.id} className="cl-photo-day">
              <h3>{dateText(visit.day)}<small>{visit.services.map(line => line.name).join(", ")}</small></h3>
              <PhotoLinks photos={visit.photos} back={`${back}#photos`} />
            </div>)}
            {data.unlinkedPhotos.length > 0 && <div className="cl-photo-day"><h3>Без визита</h3><PhotoLinks photos={data.unlinkedPhotos} back={`${back}#photos`} /></div>}
          </div> : <Empty icon="camera" title="Фото не добавлено">Фото снимают на экране приёма — «до» в начале, «после» в конце.</Empty>}
        </Section>
      </div>

      {/* ---------- Расчёты ---------- */}
      <div className="stack">
        <ClientBalance clientId={id} totals={data.balance} refundable={data.refundable} entries={[...data.entries]} pay={pay} />
      </div>
    </Tabs>
  </div>;
}

export default loadCabinetPage(ClientPage);
