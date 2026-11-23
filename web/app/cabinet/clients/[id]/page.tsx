import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionLink, Avatar, Banner, Disclosure, Empty, Field, Icon, Input, PageHeader, Row, Section, Tag } from "../../../../components/ui";
import { MutationForm } from "../../../../components/ui/mutation-form";
import { clientBalance } from "../../../../lib/balances";
import { visitHistory } from "../../../../lib/history";
import { clientEntries } from "../../../../lib/ledger-history";
import type { Photo } from "../../../../lib/photo-metadata";
import { plansFor } from "../../../../lib/plans";
import { businessClock, cabinet, dateText, money, requireId, windowText } from "../../../../lib/practice";
import { Tabs } from "../../../../components/ui/tabs";
import { Term } from "../../../../components/ui/term";
import { addAgreement, saveClient } from "../../actions";
import { ClientPlans } from "../../client-plans";
import { ClientBalance } from "../../client-balance";
import { PhotoLinks, VisitDetails } from "../../visit-details";
import { ClientFields, type Client } from "../client-fields";
import { OnceHint } from "../../../../components/ui/once-hint";

const ZERO = BigInt(0);
const visitWord = (n: number) => n % 10 === 1 && n % 100 !== 11 ? "визит" : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? "визита" : "визитов";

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

export default async function ClientPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const pay = (await searchParams).pay === "1";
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

  const client = data.client;
  const open = data.agreements.filter(agreement => !agreement.done);
  // Все фото клиента одной сеткой: из визитов (новые сверху) и без визита.
  const photos = [...data.history.flatMap(visit => visit.photos), ...data.unlinkedPhotos];
  const cutoff = (() => { const date = new Date(data.clock.day + "T00:00:00Z"); date.setUTCMonth(date.getUTCMonth() - 3); return date.toISOString().slice(0, 10); })();
  // Свежие визиты: за 3 месяца, но не меньше трёх последних.
  const recent = data.history.filter((visit, index) => visit.day >= cutoff || index < 3);
  const older = data.history.slice(recent.length);
  const years = [...new Set(older.map(visit => visit.day.slice(0, 4)))];
  return <div className="page">
    <PageHeader title={client.name} back="/cabinet/clients" backLabel="К списку клиентов"
      subtitle={[client.phone, client.source, `визитов: ${data.history.length}`].filter(Boolean).join(" · ")}
      actions={<>
        {client.phone && <ActionLink href={`tel:${client.phone.replace(/[^+\d]/g, "")}`} size="sm" variant="quiet" icon="phone" className="act-compact" aria-label="Позвонить"><span className="act-label">Позвонить</span></ActionLink>}
        <ActionLink href={`/cabinet?client=${id}#quick-appointment`} size="sm" variant="primary" icon="plus">Записать</ActionLink>
      </>} />
    {client.contraindications && <Banner tone="warn" icon="shield"><strong>Противопоказания.</strong> {client.contraindications}</Banner>}
    <div className="cols cols-flow client-cols">
      <div className="col">
        <Tabs label="Разделы карточки клиента" tabs={[
          { id: "history", label: "История", count: data.history.length, anchors: ["appointments"] },
          { id: "plan", label: "План", count: data.plans.length, anchors: ["plans"] },
          { id: "photos", label: "Фото", count: photos.length },
          { id: "money", label: "Расчёты", anchors: ["finances", "payment", "client-ledger"] },
        ]}>
          <div className="stack">
            <div className="card history-card">
              {data.history.length ? <>
                <ol className="timeline">{recent.map(visit => <li key={visit.id}>
                  <span className="t-dot" aria-hidden="true" />
                  <div className="t-body"><VisitDetails visit={visit} back={`/cabinet/clients/${id}`} /></div>
                </li>)}</ol>
                {/* Длинная история (находка U): последние 3 месяца сразу, раньше — по годам, свёрнуто. */}
                {older.length > 0 && <Disclosure summary={`Раньше: ${older.length} ${visitWord(older.length)}`} icon="clock" quiet>
                  {years.map(year => <div key={year} className="history-year">
                    <h3>{year}</h3>
                    <ol className="timeline">{older.filter(visit => visit.day.startsWith(year)).map(visit => <li key={visit.id}>
                      <span className="t-dot" aria-hidden="true" />
                      <div className="t-body"><VisitDetails visit={visit} back={`/cabinet/clients/${id}`} /></div>
                    </li>)}</ol>
                  </div>)}
                </Disclosure>}
              </> : <Empty icon="sparkle" title="Завершённых процедур пока нет.">Процедура появится здесь после закрытия приёма.</Empty>}
            </div>
            <Section title="Записи" id="appointments" icon="today" count={data.appointments.length}>
              {data.appointments.length ? <ul className="list">{data.appointments.map(appointment => <li key={appointment.id}>
                <Link className="lrow" href={`/cabinet/appointments/${appointment.id}`}>
                  <span className="lrow-main">
                    <span className="lrow-title">{dateText(appointment.day)} · {appointment.time}</span>
                    <span className="lrow-sub">{appointment.service ?? "Услуга не указана"}</span>
                  </span>
                  <span className="lrow-end">{appointment.visit ? <Tag tone="good" icon="check">Завершён</Tag> :
                    appointment.day >= data.clock.day ? <Tag tone="accent">Впереди</Tag> : <Tag tone="warn">Не закрыт</Tag>}
                    <Icon name="chevron-right" className="lrow-chev" /></span>
                </Link>
              </li>)}</ul> : <Empty icon="today" title="Записей пока нет.">Кнопка «Записать» вверху или запись из плана.</Empty>}
            </Section>
          </div>
          <div className="stack">
            <ClientPlans clientId={id} plans={[...data.plans]} clock={data.clock} />
          </div>
          <div className="stack">
            <Section title="Фото клиента" icon="image" count={photos.length}
              description={photos.length ? "Новые сверху. Сравнить «до» и «после» можно в просмотре фото." : undefined}>
              {photos.length ? <PhotoLinks photos={photos} back={`/cabinet/clients/${id}`} /> :
                <Empty icon="camera" title="Фото пока нет.">Фото снимают на экране приёма — «до» в начале, «после» в конце.</Empty>}
            </Section>
          </div>
          <div className="stack">
            <ClientBalance clientId={id} totals={data.balance} entries={[...data.entries]} pay={pay} />
          </div>
        </Tabs>
      </div>
      <div className="col col-sticky">
        {/* Сводка клиента — коротко, одной карточкой: деньги и действие у долга, заметки строкой, правка по раскрытию (находки U № 9, 10). */}
        <section className="card client-summary order-first" aria-label="Деньги и заметки клиента">
          <div className="client-money">
            <div className={BigInt(data.balance.advance) > ZERO ? "is-advance" : "is-zero"}>
              <span><Term name="advance">Аванс</Term></span><b data-testid="card-advance">{money(data.balance.advance)}</b>
              {BigInt(data.balance.advance) > ZERO ? <AdvanceBar cash={data.balance.cash} revenue={data.balance.revenue} advance={data.balance.advance} />
                : <small className="client-money-note">{BigInt(data.balance.debt) > ZERO ? "Аванса нет — услуги оплачены не полностью" : "Свободных денег клиента нет"}</small>}
            </div>
            <div className={BigInt(data.balance.debt) > ZERO ? "is-debt" : "is-zero"}>
              <span>Долг</span><b data-testid="card-debt">{money(data.balance.debt)}</b>
              {BigInt(data.balance.debt) > ZERO ? <ActionLink href={`/cabinet/clients/${id}?pay=1#payment`} size="sm" variant="primary" icon="cash" className="client-pay">Принять оплату</ActionLink>
                : <small className="client-money-note">Клиент ничего не должен</small>}
            </div>
          </div>
          {BigInt(data.balance.debt) > ZERO && <OnceHint id="debt">Долг остаётся, если клиент заплатил меньше стоимости. Закрыть его можно одной кнопкой «Принять оплату».</OnceHint>}
          {client.notes && <p className="client-notes"><Icon name="edit" />{client.notes}</p>}
          <Disclosure summary="Редактировать карточку" icon="edit" quiet>
            <MutationForm save={saveClient.bind(null, id)} submit="Сохранить карточку" variant="primary"><ClientFields client={client} /></MutationForm>
          </Disclosure>
        </section>
        <Section title="Договорённости" id="agreements" icon="agreement" count={open.length || undefined}>
          {data.agreements.length > 0 && <ul>{data.agreements.map(agreement => <li key={agreement.id} className="agree agree-compact" data-state={agreement.done ? "done" : "due"}>
            <div className="agree-body">
              <p>{agreement.note}</p>
              <small className="agree-window"><Icon name={agreement.done ? "check" : "window"} />{windowText(agreement.from, agreement.to)}{agreement.done && " · выполнено"}</small>
            </div>
          </li>)}</ul>}
          <Disclosure summary="Новая договорённость" icon="plus" open={data.agreements.length === 0}>
            <MutationForm save={addAgreement.bind(null, id)} submit="Добавить договорённость">
              <Field label="О чём договорились"><textarea name="note" maxLength={1000} required /></Field>
              <Row><Input type="date" label="С" name="from" /><Input type="date" label="По" name="to" /></Row>
            </MutationForm>
          </Disclosure>
        </Section>
      </div>
    </div>
  </div>;
}
