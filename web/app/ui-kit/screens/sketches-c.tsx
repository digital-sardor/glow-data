import { ActionLink, Button, Icon, PageHeader, Section } from "../../../components/ui";
import { ActionItem, ActionList, AdviceCard, KpiTile, NowCard, ProLock } from "../../../components/ui/cards";
import { CloseDayList } from "../../../components/ui/close-day";
import { Meter } from "../../../components/ui/meters";
import { DayTimeline, toMinutes, toTime } from "../../../components/ui/week";
import {
  SCENE, SCENE_TIME, TODAY, WD_LONG, addDays, balance, batchLeft, cabinet, client, dayItems, dayText, dayTimeline, money, monthMoney, plural, pulse,
  dayDiff, returnList, service, services, stockNeed, sum, weekday, weekdayRevenue,
} from "./data";

/* Эскизы: «Сегодня» с «Планом дня», «Сейчас», лентой и счётчиком; Советник и Пульс; «Закрыть день»; базовая версия с Pro-карточками. */

const sceneDate = () => SCENE();
const mln = (value: number) => (value / 1e6).toLocaleString("ru-RU", { maximumFractionDigits: 1 });
const dayRevenue = (date: string) => sum(cabinet().accruals.filter(a => a.date === date).map(a => a.amount));
const expectedDay = (date: string) => sum(dayItems(date).map(item => cabinet().visits.find(v => v.id === item.id)?.amount ?? service(item.serviceId!).price));

function Now() {
  const date = sceneDate();
  const dil = client("c-01");
  const advance = balance(dil.id, date);
  const prev = cabinet().visits.filter(v => v.clientId === dil.id && v.date < date).at(-1)!;
  const batch = cabinet().batches.find(b => b.id === prev.batchUse[0]?.batchId);
  const visit = cabinet().visits.find(v => v.clientId === dil.id && v.date === date)!;
  const svc = service(visit.lines[0].serviceId);
  const plan = cabinet().plans.find(p => p.clientId === dil.id && p.steps.some(s => s.visitId === visit.id));
  const step = plan?.steps.find(s => s.visitId === visit.id);
  const care = dil.notes?.split(". ").slice(1).join(". ");
  const start = visit.time, end = toTime(toMinutes(start) + svc.minutes), wait = toMinutes(start) - toMinutes(SCENE_TIME);
  return <NowCard when={`${start}–${end}`} status={`Через ${wait} мин`} name={dil.name} service={<>{svc.name}{plan && step ? ` · процедура ${step.n} из ${plan.steps.length}` : ""}</>}
    facts={[
      ...(dil.contraindications ? [{ icon: "shield" as const, tone: "warn" as const, text: <b>{dil.contraindications}</b> }] : []),
      { icon: "advance", tone: "accent", text: advance >= visit.amount ? <>Аванс <b>{money(advance)}&nbsp;сум</b> покрывает приём</> : <>Аванс {money(Math.max(0, advance))}&nbsp;сум, к оплате <b>{money(visit.amount - Math.max(0, advance))}&nbsp;сум</b></> },
      { icon: "syringe", text: <>Прошлый раз {dayText(prev.date)}{batch ? `: партия ${batch.label}` : ""}</> },
      ...(care ? [{ icon: "agreement" as const, text: <>{care}</> }] : []),
    ]}
    action={<Button variant="primary" size="lg" icon="check">Начать приём</Button>}
    aside={<Button variant="ghost" icon="image">Фото прошлого раза</Button>} />;
}

function PlanOfDay({ limit }: { limit?: number }) {
  const date = sceneDate();
  const here = new Set(dayItems(date).map(item => item.clientId));
  const all = returnList(date).filter(item => item.kind !== "birthday" && !here.has(item.clientId));
  const back = all.slice(0, limit ?? 3), more = all.length - back.length;
  const need = stockNeed(date).filter(item => item.need > item.left);
  const tomorrow = dayItems(addDays(date, 1));
  const items = [
    ...back.map(item => ({ key: item.clientId + item.kind, icon: item.kind === "debt" ? "debt" as const : "send" as const, tone: item.kind === "debt" ? "bad" as const : "accent" as const,
      title: item.name, reason: item.reason, amount: item.amount, amountLabel: item.amountLabel,
      action: <Button size="sm" icon="send">{item.kind === "debt" ? "Напомнить" : "Написать"}</Button> })),
    ...(tomorrow.length ? [{ key: "tomorrow", icon: "today" as const, tone: "neutral" as const, title: `Завтра ${tomorrow.length} ${plural(tomorrow.length, "запись", "записи", "записей")}: напомнить`,
      reason: tomorrow.map(item => `${item.start} ${item.title}`).join(", "), amount: sum(tomorrow.map(item => service(item.serviceId!).price)), amountLabel: "записи на завтра",
      action: <Button size="sm" icon="send">Написать</Button> }] : []),
    ...need.map(item => ({ key: item.id, icon: "stock" as const, tone: "warn" as const, title: item.name, reason: `Докупить: на записи до ${dayText(item.until)} нужно ${item.need}, есть ${item.left}`, amount: undefined, amountLabel: undefined,
      action: <Button size="sm">В список</Button> })),
  ];
  const total = sum(items.map(item => item.amount ?? 0));
  return <Section title="План дня" icon="plan" count={items.length} description={`Если сделать всё — около ${mln(total)} млн сум в записях и оплатах`} flush>
    <div style={{ padding: "0 18px 4px" }}><ActionList label="План дня">
      {items.map(item => <ActionItem key={item.key} icon={item.icon} tone={item.tone} title={item.title} reason={item.reason} amount={item.amount} amountLabel={item.amountLabel} action={item.action} />)}
    </ActionList>
    {more > 0 && <div className="action-more"><ActionLink href="/ui-kit/screens/return" size="sm" icon="arrow-right">{`Ещё ${more} в «Вернуть»`}</ActionLink></div>}</div>
  </Section>;
}

function DayCounter() {
  const date = sceneDate();
  const done = sum(cabinet().visits.filter(v => v.date === date && v.time < SCENE_TIME).map(v => v.amount));
  const expected = expectedDay(date);
  return <Meter label="Счётчик дня" total={expected}
    head={<><b>{money(done)}&nbsp;сум</b><span>из {money(expected)} за день</span></>}
    parts={[{ value: done, label: `Закрыто ${money(done)}`, tone: "good" }, { value: expected - done, label: `Впереди ${money(expected - done)}`, tone: "hatch" }]} />;
}

export function TodaySketch() {
  const date = sceneDate();
  const items = dayTimeline(date, { date, time: SCENE_TIME });
  return <div className="page">
    <PageHeader title="Сегодня" subtitle={`${dayText(date)}, ${WD_LONG[weekday(date)]} · ${dayItems(date).length} записей`} actions={<Button icon="plus">Записать клиента</Button>} />
    <div className="cols">
      <div className="col">
        <Now />
        <Section title="День" icon="today" action={<div className="seg" role="group" aria-label="Вид"><button aria-pressed="true">День</button><button aria-pressed="false">Неделя</button></div>}>
          <DayCounter />
          <DayTimeline items={items.map(item => ({ ...item, href: "#" }))} now={SCENE_TIME} label={`Записи, ${dayText(date)}`} />
        </Section>
      </div>
      <div className="col"><PlanOfDay /></div>
    </div>
  </div>;
}

export function AdvisorSketch() {
  const today = TODAY();
  const p = pulse(today);
  const pct = (value: number) => `${Math.round(value * 100)} %`;
  const pts = (a: number, b: number) => { const d = Math.round((a - b) * 100); return `${d > 0 ? "+" : d < 0 ? "−" : ""}${Math.abs(d)} · было ${Math.round(b * 100)} %`; };
  const byDay = weekdayRevenue().sort((a, b) => b.perDay - a.perDay);
  const best = byDay[0], worst = byDay.at(-1)!;
  const course = returnList(today).filter(item => item.kind === "course");
  const expiring = cabinet().batches.map(b => ({ b, left: batchLeft(b.id, today) })).filter(x => x.left > 0).sort((a, b) => a.b.expires.localeCompare(b.b.expires))[0];
  const lips = services().find(s => s.id === "s-lips")!;
  const checkDelta = p.now.avgCheck - p.before.avgCheck;
  return <div className="page">
    <PageHeader title="Аналитика" subtitle={`Пульс кабинета и подсказки · 1–${Number(today.slice(8))} ноября`} />
    <Section title="Пульс кабинета" icon="line" description={`Рядом с цифрой — разница к ${p.prevLabel}`}>
      <dl className="kpis">
        <KpiTile label="Возвращаются" value={pct(p.now.returnShare)} delta={pts(p.now.returnShare, p.before.returnShare)} good={p.now.returnShare >= p.before.returnShare} note="клиентки, бывшие раньше" />
        <KpiTile label="Загрузка часов" value={pct(p.now.load)} delta={pts(p.now.load, p.before.load)} good={p.now.load >= p.before.load} note="от рабочих часов" />
        <KpiTile label="С предоплатой" value={pct(p.now.prepaidShare)} delta={pts(p.now.prepaidShare, p.before.prepaidShare)} good={p.now.prepaidShare >= p.before.prepaidShare} note="визиты из аванса" />
        <KpiTile label="Долги" money={p.debts} note={`${p.debtors} ${plural(p.debtors, "клиентка", "клиентки", "клиенток")}`} />
        <KpiTile label="Средний чек" money={p.now.avgCheck} delta={`${checkDelta >= 0 ? "+" : "−"}${money(Math.abs(checkDelta))} сум`} good={checkDelta >= 0} />
      </dl>
    </Section>
    <Section title="Советник" icon="sparkle" description="Одна мысль — одно действие. Подсказки считаются из ваших данных каждый день.">
      <div className="advice-strip">
        <AdviceCard tone="accent" icon="course" title={`${course.length} ${plural(course.length, "клиентка", "клиентки", "клиенток")} курса без записи`}
          action={<ActionLink href="#" size="sm" icon="send">Написать</ActionLink>} source="по планам курсов">
          {course.map(item => item.name.split(" ")[0]).join(", ")} — следующая процедура в ближайшие три недели, а записи нет. Это <b>{money(sum(course.map(item => item.amount ?? 0)))}&nbsp;сум</b>.
        </AdviceCard>
        <AdviceCard tone="good" icon="bars" title={`Самый доходный день — ${WD_LONG[best.weekday]}`}
          action={<ActionLink href="#" size="sm">Открыть график</ActionLink>} source={`за 12 месяцев, ${best.days} ${plural(best.days, "день", "дня", "дней")}`}>
          В среднем <b>{money(best.perDay)}&nbsp;сум</b> за день, а {WD_LONG[worst.weekday]} — <b>{money(worst.perDay)}&nbsp;сум</b>. Свободные окна выгоднее предлагать на {WD_LONG[best.weekday] === "среда" ? "среду" : WD_LONG[best.weekday] === "пятница" ? "пятницу" : WD_LONG[best.weekday] === "суббота" ? "субботу" : WD_LONG[best.weekday]}.
        </AdviceCard>
        {expiring && dayDiff(today, expiring.b.expires) <= 60 ? <AdviceCard tone="warn" icon="batch" title={`Партия ${expiring.b.label} скоро истекает`}
          action={<ActionLink href="#" size="sm">К партии</ActionLink>} source={expiring.b.series}>
          Годна до <b>{dayText(expiring.b.expires)}</b>, осталось {expiring.left}. Берите её первой.
        </AdviceCard> : p.now.prepaidShare < p.before.prepaidShare ? <AdviceCard tone="warn" icon="advance" title={`Из аванса — только ${pct(p.now.prepaidShare)} визитов`}
          action={<ActionLink href="#" size="sm">Клиентки курса</ActionLink>} source={`к ${p.prevLabel}: ${pct(p.before.prepaidShare)}`}>
          Предложите оплатить курс сразу: аванс держит запись и снимает долги. Сейчас долгов <b>{money(p.debts)}&nbsp;сум</b>.
        </AdviceCard> : null}
        <AdviceCard tone="accent" icon="clock" title="Самый доходный час — губы"
          action={<ActionLink href="#" size="sm">Услуги</ActionLink>} source={`${lips.count} визитов за год`}>
          Контурная пластика губ даёт <b>{money(lips.perHour)}&nbsp;сум</b> в час после препарата — больше любой другой услуги.
        </AdviceCard>
      </div>
    </Section>
  </div>;
}

export function CloseDaySketch() {
  const date = sceneDate();
  const visits = cabinet().visits.filter(v => v.date === date);
  const cash = sum(cabinet().payments.filter(p => p.date === date && p.method === "Наличные" && p.type === "in").map(p => p.amount));
  const tomorrow = dayItems(addDays(date, 1));
  const need = stockNeed(addDays(date, 1)).filter(item => item.need > item.left);
  const agreed = cabinet().agreements.filter(a => a.created === date);
  const revenue = dayRevenue(date);
  return <div className="page">
    <PageHeader title="Закрыть день" back="#" backLabel="Сегодня" subtitle={`${dayText(date)}, ${WD_LONG[weekday(date)]} · ${visits.length} ${plural(visits.length, "приём", "приёма", "приёмов")}, ${money(revenue)} сум`} />
    <div className="cols">
      <Section title="Перед уходом" icon="check">
        <CloseDayList summary={<><span>{visits.length} {plural(visits.length, "приём", "приёма", "приёмов")} · {money(revenue)}&nbsp;сум выручки</span><span>Завтра {tomorrow.length} {plural(tomorrow.length, "запись", "записи", "записей")}, первая в {tomorrow[0]?.start}</span></>} items={[
          { id: "visits", icon: "check", title: `Все ${visits.length} ${plural(visits.length, "приём", "приёма", "приёмов")} закрыты`, sub: "Препараты списаны, оплаты приняты", done: true, locked: true },
          { id: "cash", icon: "cash", title: `Сверить наличные: ${money(cash)} сум`, sub: "Столько пришло наличными сегодня. Если в кассе иначе — запишите разницу обратной записью.", action: <Button size="sm">Сверить</Button> },
          { id: "tomorrow", icon: "send", title: `Завтра ${tomorrow.length} ${plural(tomorrow.length, "запись", "записи", "записей")}: напомнить`, sub: tomorrow.map(item => `${item.start} ${item.title}`).join(" · "), action: <Button size="sm" icon="send">Написать</Button> },
          { id: "agreed", icon: "agreement", title: `Договорённости записаны: ${agreed.length}`, sub: agreed.map(a => `${client(a.clientId).firstName} — ${a.windowLabel}`).join(" · "), done: true },
          ...(need.length ? [{ id: "buy", icon: "stock" as const, title: `Купить: ${need.map(item => item.name).join(", ")}`, sub: need.map(item => `нужно ${item.need}, есть ${item.left}`).join(" · "), action: <Button size="sm">В список</Button> }] : []),
        ]} />
      </Section>
      <Section title="Оплаты за день" icon="cash" description="Сверьте с кассой и банком">
        <dl className="kpis kpis-2">
          {(["Наличные", "Карта", "Перевод"] as const).map(method => <KpiTile key={method} label={method} value={`${money(sum(cabinet().payments.filter(p => p.date === date && p.method === method && p.type === "in").map(p => p.amount)))}\u00a0сум`} />)}
          <KpiTile label="Всего пришло" value={`${money(sum(cabinet().payments.filter(p => p.date === date && p.type === "in").map(p => p.amount)))}\u00a0сум`} lead />
        </dl>
      </Section>
    </div>
  </div>;
}

export function BasicSketch() {
  const date = sceneDate();
  const back = returnList(date).filter(item => item.kind !== "debt" && item.kind !== "birthday");
  const worth = sum(back.map(item => item.amount ?? 0));
  const nov = monthMoney("2026-11", TODAY());
  const returnLock = <ProLock title="Вернуть клиенток" figure={String(back.length)} unit={`${plural(back.length, "клиентку", "клиентки", "клиенток")} пора позвать · около ${mln(worth)} млн сум`}
          text="Список с причинами — курс без записи, пора на повтор, давно не была — и готовое сообщение в одно касание."
          action={<Button variant="primary" size="sm" icon="sparkle">Открыть в Pro</Button>} hint="Переключить можно в любой момент" />;
  return <div className="page">
    <PageHeader title="Сегодня" subtitle={`${dayText(date)}, ${WD_LONG[weekday(date)]} · базовая версия`} actions={<Button icon="plus">Записать клиента</Button>} />
    <div className="cols">
      <div className="col">
        <Section title="День" icon="today">
          <DayTimeline items={dayTimeline(date, { date, time: SCENE_TIME }).map(item => ({ ...item, href: "#" }))} now={SCENE_TIME} label={`Записи, ${dayText(date)}`} />
        </Section>
      </div>
      <div className="col">
        {returnLock}
        <ProLock title="Чистая прибыль" figure={money(nov.revenue - nov.prepCost)} unit="сум за ноябрь после препаратов"
          text="С расходами и арендой Pro покажет прибыль, цену рабочего дня и после какого приёма день окупается."
          action={<Button size="sm" icon="sparkle">Открыть в Pro</Button>} />
      </div>
    </div>
  </div>;
}
