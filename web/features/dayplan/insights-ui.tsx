import { cabinet, dateText, money } from "../../lib/practice";
import { explainPeriods, strongestChange } from "./comparison";
import { periodTotals } from "../../lib/analytics";
import { addDays } from "../schedule/time";
import { quickLink } from "../schedule/slot-link";
import { freeSlots } from "../schedule/data";
import { ActionLink, Disclosure, Empty, Section } from "../../components/ui";
import { AdviceCard, KpiTile } from "../../components/ui/cards";
import { dayActions } from "./index";
import { cabinetPulse } from "./insights";
import { can } from "../../lib/features";

function delta(now: number | null, before: number | null, cash = false) {
  if (now === null || before === null) return undefined;
  const change = now - before;
  if (change === 0) return "Без изменений";
  return `${change > 0 ? "+" : "−"}${cash ? money(Math.abs(change)) : Math.abs(change) + " п. п."}`;
}
const percent = (value: number | null) => (value === null ? "—" : String(value) + " %");

export async function Pulse({ date, to }: { date: string; to: string }) {
  const end = to < date ? to : date;
  const { now, before, from, previousFrom, previousEnd } = await cabinetPulse(end);
  return (
    <Section
      id="cabinet-pulse"
      className="dayplan"
      title="Пульс кабинета"
      icon="line"
      description={`${dateText(from)} — ${dateText(end)}. Изменение к ${dateText(previousFrom)} — ${dateText(previousEnd)}.`}
    >
      <dl className="kpis">
        <KpiTile
          label="Вернулись"
          value={percent(now.returning)}
          delta={delta(now.returning, before.returning)}
          note="Уже были до начала периода"
        />
        <KpiTile
          label="Загрузка часов"
          value={percent(now.load)}
          delta={delta(now.load, before.load)}
          note={now.load === null ? "Нет рабочих часов" : "Занято в рабочем графике"}
        />
        <KpiTile
          label="С предоплатой"
          value={percent(now.prepaid)}
          delta={delta(now.prepaid, before.prepaid)}
          note="Из аванса к началу дня"
        />
        <KpiTile
          label="Долги"
          money={now.debt}
          delta={delta(now.debt, before.debt, true)}
          note="На конец периода"
        />
        <KpiTile
          label="Средний чек"
          money={now.average ?? undefined}
          value="—"
          delta={delta(now.average, before.average, true)}
          note="По начислениям за приёмы"
        />
      </dl>
    </Section>
  );
}

export async function Advisor({ date }: { date: string }) {
  // Use two full, equal 28-day windows. Today's unfinished work must not
  // trigger an outreach recommendation before the appointments take place.
  const through=addDays(date,-1);
  const from=addDays(through,-27);
  const previousFrom=addDays(through,-55);
  const previousEnd=addDays(through,-28);
  const [actions,allowHours,allowCosts,allowServices,allowSchedule] = await Promise.all([
    dayActions(date),can("scheduleGaps"),can("expenses"),can("analytics"),can("schedule"),
  ]);
  const info=await cabinet(async sql=>{
    const [slots,breakdown,current,prior,weak]=await Promise.all([
      allowHours && allowSchedule ? freeSlots(date,addDays(date,6),60,sql) : [],
      explainPeriods(sql,through,allowCosts,allowServices),
      periodTotals(sql,{from,to:through}),
      periodTotals(sql,{from:previousFrom,to:previousEnd}),
      allowServices ? sql<{name:string;visits:number;remaining:string}[]>`
        with grouped as (
          select v.id,(array_agg(c.service_id order by c.recorded_on,c.id) filter(where c.reversal_of is null and c.service_id is not null))[1] service,
            sum(c.amount_sum) as revenue
          from glow.visits v join glow.charges c on c.visit_id=v.id
          where v.visited_on between ${from} and ${through} and c.recorded_on<=${through} group by v.id
        ), costs as (
          select m.visit_id,sum(-m.amount_delta_sum) cost from glow.stock2_movements m
          where m.visit_id = any(array(select id from grouped)) and m.recorded_on<=${through}
          group by m.visit_id
        )
        select s.name,count(*)::int visits,sum(g.revenue-coalesce(c.cost,0))::text as remaining
          from grouped g join glow.services s on s.id=g.service left join costs c on c.visit_id=g.id
          group by s.id,s.name having count(*)>=3 and sum(g.revenue-coalesce(c.cost,0))<=0
          and sum(coalesce(c.cost,0))>0 order by sum(g.revenue-coalesce(c.cost,0)),s.name limit 1` : [],
    ]);
    const slot=slots.find(s=>s.tight&&!s.leavesShortGap && s.time.endsWith(":00")) ??
      slots.find(s=>Number(s.time.slice(3))%15===0) ?? slots[0];
    const ids=actions.flatMap(a=>a.candidateId?[a.candidateId]:[]);
    // Предлагаем только из очереди возврата, без будущей записи, с известной длительностью.
    const [candidate]=slot && ids.length ? await sql<{id:string; minutes:number}[]>`
      select c.id,last.minutes from glow.clients c
      join lateral (
        select a.duration_minutes as minutes from glow.visits v
        join glow.appointments a on a.id=v.appointment_id
        where v.client_id=c.id order by v.visited_on desc,v.created_at desc limit 1
      ) last on true where c.id=any(${ids}::uuid[]) and c.archived_at is null and last.minutes between 1 and 60
      and not exists(select from glow.appointments a where a.client_id=c.id and a.scheduled_on>=${date}
        and a.status='booked' and not exists(select from glow.visits v where v.appointment_id=a.id))
      order by array_position(${ids}::uuid[],c.id) limit 1` : [];
    return {slot,weak:weak[0],current,prior,...breakdown,candidate};
  });
  const {current:now,prior:before}=info;
  const period = `p=custom&from=${from}&to=${through}&cmp=prev`;
  const back = actions.find((a) => a.kind === "return"),
    buy = actions.find((a) => a.kind === "buy"),
    debt = actions.find((a) => a.kind === "debt");
  const suggestions = [];
  const guest=info.candidate && actions.find(a=>a.candidateId===info.candidate.id);
  const effect=strongestChange(info.items,now.visits,before.visits,-1);
  if (back)
    suggestions.push(
      <AdviceCard
        key="return"
        icon="send"
        title={back.reason}
        action={
          <ActionLink href={back.href} size="sm">
            {back.button}
          </ActionLink>
        }
      >
        {back.title}
        {back.amount !== undefined && ` · возможная запись ${money(back.amount)}`}.
      </AdviceCard>,
    );
  if (buy)
    suggestions.push(
      <AdviceCard
        key="stock"
        icon="stock"
        tone="warn"
        title={buy.title}
        action={
          <ActionLink href={buy.href} size="sm">
            К закупке
          </ActionLink>
        }
      >
        {buy.reason}
      </AdviceCard>,
    );
  if (debt)
    suggestions.push(
      <AdviceCard
        key="debt"
        icon="debt"
        tone="warn"
        title="Напомнить об остатке оплаты"
        action={
          <ActionLink href={debt.href} size="sm">
            {debt.button}
          </ActionLink>
        }
      >
        {debt.title} · {money(debt.amount ?? 0)} по расчётам клиента.
      </AdviceCard>,
    );
  if(info.slot) suggestions.push(<AdviceCard key="slot" icon="clock"
    title={`Свободный час · ${dateText(info.slot.date)}`}
    action={<ActionLink href={quickLink(info.slot.date,info.slot.time,info.candidate?.minutes??60,info.candidate?.id)} size="sm">К записи</ActionLink>}>
    {info.slot.time}–{info.slot.end} по графику. {guest && info.candidate
      ? <>Можно предложить время клиенту «{guest.title}». Прошлый приём — {info.candidate.minutes} мин. Сначала согласуйте время.</>
      : "При сохранении проверим занятость ещё раз."}
  </AdviceCard>);
  if(info.weak) suggestions.push(<AdviceCard key="margin" icon="stock" tone="warn"
    title="Проверьте стоимость процедуры"
    action={<ActionLink href={`/cabinet/analytics?${period}#services`} size="sm">К услугам</ActionLink>}>
    «{info.weak.name}» · за 28 дней после препаратов осталось {money(Number(info.weak.remaining))}. Проверьте списания и цену.
  </AdviceCard>);
  if(info.expenses>info.older && info.older>0 && info.expense)
    suggestions.push(<AdviceCard key="expenses" icon="finance" tone="warn" title="Расходы кабинета выросли"
      action={<ActionLink href="/cabinet/settings#expenses" size="sm">К расходам</ActionLink>}>
      За 28 дней потрачено {money(info.expenses)}, на {money(info.expenses-info.older)} больше, чем за предыдущие 28 дней. Наибольший рост — «{info.expense.name}» (+{money(info.expense.delta)}).
    </AdviceCard>);
  if(now.clients<before.clients && before.clients>=10 && before.clients-now.clients>=2)
    suggestions.push(<AdviceCard key="people" icon="clients" title="Меньше клиентов за полные 28 дней"
      action={<ActionLink href="/cabinet/clients?seg=due" size="sm">Кому пора написать</ActionLink>}>
      За 28 дней по {dateText(through)} клиентов {now.clients} вместо {before.clients}. Новых — {info.people.fresh} вместо {info.people.previous},
      повторных — {now.clients-info.people.fresh} вместо {before.clients-info.people.previous}.
      {info.people.year>=10 && <> За те же дни недели 52 недели назад — {info.people.year} клиентов.</>}
    </AdviceCard>);
  if (now.check !== null && before.check !== null && now.check < before.check && now.visits>=10 && before.visits>=10)
    suggestions.push(
      <AdviceCard
        key="check"
        icon="cash"
        title="Средний чек снизился"
        action={
          <ActionLink href="/cabinet/finances" size="sm">
            К финансам
          </ActionLink>
        }
      >
        За четыре недели средний чек составил {money(now.check)}, в предыдущие четыре — {money(before.check)}.
        {effect && <> Наибольший вклад в снижение — «{effect.name}» ({money(effect.change)} на визит с учётом частоты услуги).</>}
      </AdviceCard>,
    );
  return (
    <Section
      id="day-advisor"
      className="dayplan"
      title="Советник"
      icon="sparkle"
      description={`Подсказки на ${dateText(date)}`}
    >
      {suggestions.length ? (
        <>
          <div className="advice-strip">{suggestions.slice(0, 3)}</div>
          {suggestions.length>3 && <Disclosure quiet summary={`Ещё подсказки · ${suggestions.length-3}`}>
            <div className="advice-strip">{suggestions.slice(3)}</div>
          </Disclosure>}
        </>
      ) : (
        <Empty title="Пока нет подсказок" icon="check" />
      )}
    </Section>
  );
}
