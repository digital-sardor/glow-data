import { ActionLink, Avatar, Button, Empty, Icon, PageHeader, Section, Tag } from "../../../components/ui";
import { ValueBars } from "../../../components/ui/charts";
import { ActionItem, ActionList, KpiTile } from "../../../components/ui/cards";
import { MessageComposer, type MessageChannel } from "../../../components/ui/message";
import { Meter } from "../../../components/ui/meters";
import { QtyInput } from "../../../components/ui/quantity";
import { ProcedureTimer } from "../../../components/ui/timer";
import { SlotPicker } from "../../../components/ui/schedule-pick";
import { toMinutes, toTime } from "../../../components/ui/week";
import {
  SCENE, TODAY, addDays, balance, batchLeft, cabinet, client, dayText, dayTimeline, money, monthMoney, monthStats, plural, returnList, service, services, sum, weekday, WD_SHORT,
} from "./data";

/* Эскизы: новые блоки приёма, «Вернуть», лист сообщения, расходы и прибыль. */

const kindIcon = { course: "course", repeat: "refresh", control: "shield", long: "clock", birthday: "sparkle", debt: "debt" } as const;
const kindTone = { course: "accent", repeat: "accent", control: "good", long: "neutral", birthday: "warn", debt: "bad" } as const;
const kindLabel = { course: "Курс без записи", repeat: "Пора на повтор", control: "Контрольный визит", long: "Давно не была", birthday: "День рождения", debt: "Долг" } as const;

/** Свободные окна ближайших рабочих дней — для выбора слота и текста сообщения. */
function freeDays(from: string, count: number) {
  const days: { date: string; label: string; slots: { time: string; note?: string }[] }[] = [];
  for (let i = 0; days.length < count && i < 14; i++) {
    const date = addDays(from, i);
    if (weekday(date) === 6) continue;
    // Окно разбивается на начала приёма через час: 10:00, 11:00… — столько, сколько помещается часовая процедура.
    const starts = dayTimeline(date).filter(item => item.state === "free" && item.minutes >= 60)
      .flatMap(item => Array.from({ length: Math.floor(item.minutes / 60) }, (_, k) => toTime(toMinutes(item.start) + k * 60)));
    days.push({ date, label: `${WD_SHORT[weekday(date)]}, ${dayText(date).replace(/^(\d+ \S{3})\S+$/, "$1")}`, slots: starts.slice(0, 8).map(time => ({ time })) });
  }
  return days;
}

export function VisitSketch() {
  const scene = SCENE();
  const dil = client("c-01");
  const svc = service("s-biorev");
  const batchB = cabinet().batches.find(b => b.prepId === "p-ha" && b.label === "B")!;
  const left = batchLeft(batchB.id, addDays(scene, -1));
  const prev = cabinet().visits.filter(v => v.clientId === dil.id && v.date < scene).at(-1)!;
  const prevBatch = cabinet().batches.find(b => b.id === prev.batchUse[0]?.batchId);
  const advance = balance(dil.id, scene);
  const next = freeDays(addDays(scene, 21), 4);
  const visit = cabinet().visits.find(v => v.clientId === dil.id && v.date === scene);
  return <div className="page task-page">
    <PageHeader title="Закрытие приёма" back="#" backLabel="К записи" subtitle={`${dil.name} · ${svc.name} · процедура 3 из 4`} />
    <Banner />
    <div className="cols">
      <div className="col">
        <Section title="Повторить прошлый приём" icon="refresh" description={`${dayText(prev.date)}: ${svc.name.toLowerCase()}, ${prevBatch ? `партия ${prevBatch.label}` : ""}, ${money(prev.amount)} сум`}>
          <ul className="now-facts">
            <li><Icon name="tag" /><span><b>{svc.name}</b> · цена курса {money(svc.coursePrice!)}&nbsp;сум</span></li>
            <li><Icon name="syringe" /><span><b>Ревиталь HA 2 мл</b> · партия {batchB.label} · {batchB.series}<br />Партия {prevBatch?.label} закончилась — подставлена следующая по сроку</span></li>
            <li data-tone="accent"><Icon name="advance" /><span>Оплата из аванса · <b>{money(advance)}&nbsp;сум</b> на счету</span></li>
          </ul>
          <div><Button icon="refresh">Подставить как в прошлый раз</Button></div>
        </Section>
        <Section title="Расход препарата" icon="syringe" description="Дробно: 0,3 мл, 20 ед. Норма — из паспорта услуги.">
          <QtyInput name="qty" label={`Ревиталь HA 2 мл · партия ${batchB.label}`} unit="шприц" defaultValue={1000} step={100} chips={[300, 500, 1000, 1500, 2000]}
            max={left * 1000} norm={1000} left={`В партии ${batchB.label} осталось ${left} ${plural(left, "шприц", "шприца", "шприцев")} · годен до ${dayText(batchB.expires)} ${batchB.expires.slice(0, 4)}`} />
        </Section>
      </div>
      <div className="col">
        <Section title="Таймер процедуры" icon="clock" description="Шаги — из паспорта услуги. Звук — по окончании шага.">
          <ProcedureTimer steps={[{ label: "Анестезия", minutes: 20 }, { label: "Процедура", minutes: 40 }]} />
        </Section>
        <Section title="Следующий визит" icon="window" description={`Через 3–4 недели · ${next[0].date.slice(0, 7) === next.at(-1)!.date.slice(0, 7) ? Number(next[0].date.slice(8)) : dayText(next[0].date)}–${dayText(next.at(-1)!.date)}`}>
          <SlotPicker name="next" days={next} />
          <div className="form-actions"><Button icon="today">Записать на выбранное</Button><Button variant="ghost">Договориться без времени</Button></div>
        </Section>
      </div>
    </div>
    <div className="dock dock-task">
      <div className="dock-sum"><span>Из аванса</span><b>{money(visit?.amount ?? svc.price)}&nbsp;сум</b></div>
      <Button variant="primary" size="lg" icon="check" block>Закрыть приём</Button>
    </div>
  </div>;
}

function Banner() {
  return <div className="banner banner-warn"><Icon name="shield" /><div><strong>Аллергия на лидокаин.</strong> Анестезия — без лидокаина.</div></div>;
}

export function ReturnSketch() {
  const list = returnList(TODAY());
  const total = sum(list.map(item => item.amount ?? 0).filter((_, i) => list[i].kind !== "debt"));
  const groups = (["course", "repeat", "control", "long", "birthday", "debt"] as const).map(kind => ({ kind, items: list.filter(item => item.kind === kind) })).filter(group => group.items.length);
  const people = new Set(list.map(item => item.clientId)).size;
  return <div className="page">
    <PageHeader title="Вернуть" subtitle={`${list.length} ${plural(list.length, "повод", "повода", "поводов")} у ${people} ${plural(people, "клиентки", "клиенток", "клиенток")} · около ${String(Math.round(total / 1e5) / 10).replace(".", ",")} млн сум, если вернутся`} />
    <div className="chips chips-row" role="group" aria-label="Причина">
      <button className="chip" aria-pressed="true">Все <span className="count">{list.length}</span></button>
      {groups.map(group => <button key={group.kind} className="chip" aria-pressed="false">{kindLabel[group.kind]} <span className="count">{group.items.length}</span></button>)}
    </div>
    <div className="cols">
      <div className="col">
        {groups.map(group => <Section key={group.kind} title={kindLabel[group.kind]} count={group.items.length} icon={kindIcon[group.kind]}>
          <ActionList label={kindLabel[group.kind]}>
            {group.items.slice(0, 3).map(item => <ActionItem key={item.clientId + item.kind} icon={kindIcon[item.kind]} tone={kindTone[item.kind]} title={item.name} reason={item.reason}
              amount={item.amount} amountLabel={item.amountLabel}
              action={<Button size="sm" icon="send">Написать</Button>} />)}
          </ActionList>
          {group.items.length > 3 && <div className="action-more"><Button size="sm" variant="ghost">{`Показать ещё ${group.items.length - 3}`}</Button></div>}
        </Section>)}
      </div>
      <div className="col col-sticky">
        <Section title="Что вернули напоминания" icon="bars" description="Написали → записались → пришли. Считается с первого касания.">
          <Empty icon="send" title="Пока нет касаний">После первого «Написать» здесь появится: сколько ответили, записались и сколько денег это принесло.</Empty>
        </Section>
      </div>
    </div>
  </div>;
}

export function MessageSketch() {
  const target = returnList(TODAY()).find(item => item.kind === "repeat" || item.kind === "course")!;
  const c = client(target.clientId);
  const free = freeDays(addDays(TODAY(), 1), 3).filter(day => day.slots.length).slice(0, 2);
  const windows = free.map(day => `${day.label.split(", ")[0].toLowerCase()} ${dayText(day.date)} в ${day.slots[0].time}`).join(" или ");
  const last = cabinet().visits.filter(v => v.clientId === c.id).at(-1)!;
    const channel = (c.contactChannel === "whatsapp" || c.contactChannel === "telegram" ? c.contactChannel : "phone") as MessageChannel;
  const templates = [
    { key: "repeat", label: "Пора на повтор", text: `Здравствуйте, ${c.firstName}! Это Ойдин. ${dayText(last.date)} у нас была процедура «${service(last.lines[0].serviceId).name}» — как раз подходит время повторить. Есть ${windows} — какое удобнее?` },
    { key: "care", label: "Как самочувствие", text: `Здравствуйте, ${c.firstName}! Как кожа после процедуры ${dayText(last.date)}? Если что-то беспокоит — напишите, подскажу.` },
    { key: "short", label: "Коротко", text: `Здравствуйте, ${c.firstName}! Есть свободное окно: ${windows}. Записать вас?` },
  ];
  return <div className="page">
    <PageHeader title="Вернуть" subtitle="Лист «Написать» поверх списка" />
    <div className="sheet-demo" role="dialog" aria-label={`Написать: ${c.name}`}>
      <div className="sheet-demo-grip" aria-hidden="true" />
      <header className="sheet-demo-head">
        <Avatar name={c.name} />
        <div><h2>{c.name}</h2><p>{target.reason}</p></div>
        <button className="icon-btn" aria-label="Закрыть"><Icon name="close" /></button>
      </header>
      <MessageComposer to={c.name} phone={c.phone} channel={channel} templates={templates} />
      <div className="links-row"><Button>Через неделю</Button><Button>Не беспокоить</Button></div>
    </div>
  </div>;
}

export function ProfitSketch() {
  const today = TODAY();
  const nov = monthMoney("2026-11", today);
  const oct = monthMoney("2026-10", "2026-10-23");
  const octFull = monthMoney("2026-10", "2026-10-31");
  const stats = monthStats("2026-11", today);
  const top = services().filter(s => s.count >= 3).sort((a, b) => b.perHour - a.perHour);
  const profit = nov.revenue - nov.prepCost - nov.expensesTotal;
  const day = Number(today.slice(8));
  return <div className="page">
    <PageHeader title="Финансы" subtitle={`Ноябрь 2026 · 1–${day} ноября`} actions={<Button variant="primary" icon="plus">Расход</Button>} />
    <dl className="kpis">
      <KpiTile label="Выручка" money={nov.revenue} delta={`${nov.revenue >= oct.revenue ? "+" : "−"}${money(Math.abs(nov.revenue - oct.revenue))} к 1–23 окт.`} good={nov.revenue >= oct.revenue} dot="var(--s1)" />
      <KpiTile label="Препараты" money={nov.prepCost} note="списано на приёмах" dot="var(--s2)" />
      <KpiTile label="Аренда и прочее" money={nov.expensesTotal} note={nov.expenses.length ? undefined : "аренда не задана"} noteTone={nov.expenses.length ? undefined : "warn"} dot="var(--s4)" />
      <KpiTile label="Чистая прибыль" lead money={profit} note={nov.expenses.length ? "после препаратов и расходов" : "пока только после препаратов"} dot="var(--s6)" />
      <KpiTile label="Доход в час" money={stats.perBookedHour} note="час приёма, до расходов" />
    </dl>
    <div className="cols">
      <div className="col">
        <Section title="Цель месяца" icon="plan" description="Цель задаётся в деньгах — пересчитываем в приёмы и рабочие дни.">
          <Meter label="Цель ноября" total={Math.max(octFull.revenue, nov.revenue) * 1.15} size="lg"
            head={<><b>{money(nov.revenue)}&nbsp;сум</b><span>цель {money(octFull.revenue)}&nbsp;сум — как весь октябрь</span></>}
            parts={[{ value: nov.revenue, label: `Сделано 1–${day} ноября`, tone: "accent" }]} target={octFull.revenue} targetLabel="Цель"
            foot={nov.revenue >= octFull.revenue ? <>Цель достигнута, впереди ещё <b>{stats.leftWorkDays} {plural(stats.leftWorkDays, "рабочий день", "рабочих дня", "рабочих дней")}</b>.</>
              : <>Осталось <b>{money(octFull.revenue - nov.revenue)}&nbsp;сум</b> — по <b>{money(Math.ceil((octFull.revenue - nov.revenue) / Math.max(1, stats.leftWorkDays) / 1000) * 1000)}&nbsp;сум</b> в каждый из {stats.leftWorkDays} {plural(stats.leftWorkDays, "оставшегося рабочего дня", "оставшихся рабочих дней", "оставшихся рабочих дней")}.</>} />
        </Section>
        <Section title="Закупки препаратов ноября" icon="stock" description="Уже учтены в плитке «Препараты» по мере списания" flush>
          <ul className="list" style={{ padding: "0 18px 8px" }}>
            {nov.purchases.map(item => <li key={item.date + item.title} className="lrow">
              <span className="lrow-main"><span className="lrow-title">{item.title.split(" · ")[0]}</span><span className="lrow-sub">{dayText(item.date)} · {item.sub.split(" · ")[0]}</span></span>
              <span className="lrow-end"><span className="money">{money(item.amount)}<span className="unit">&nbsp;сум</span></span></span>
            </li>)}
            <li className="lrow lrow-wrap">
              <span className="icon-tile" data-tone="warn" aria-hidden="true"><Icon name="finance" /></span>
              <span className="lrow-main"><span className="lrow-title">Аренда</span><span className="lrow-sub">Не задана — без неё прибыль и цена рабочего дня неполные</span></span>
              <span className="lrow-end"><Button size="sm" icon="plus">Задать</Button></span>
            </li>
          </ul>
        </Section>
      </div>
      <div className="col">
        <Section title="Доход в час по услугам" icon="clock" description="Выручка минус препарат, на час приёма. 12 месяцев.">
          <ValueBars caption="Доход в час по услугам" rows={top.map(item => ({ label: item.name, value: item.perHour, text: `${money(item.perHour)} сум`, note: `${item.count} ${plural(item.count, "визит", "визита", "визитов")}` }))} />
        </Section>
        <Section title="Что если" icon="sparkle" description="Посчитано по вашей выручке за час приёма и загрузке ноября.">
          <ActionList label="Что если">
            <ActionItem icon="plus" tone="accent" title="Поднять цены на 10 %" reason={`При тех же ${stats.visits} визитах ноября`} amount={Math.round(nov.revenue * 0.1)} amountLabel="плюс к выручке" />
            <ActionItem icon="today" tone="accent" title="Загрузка +10 п." reason={`Ещё ${Math.round(stats.capHours * 0.1)} ч приёмов в месяц`} amount={Math.round(stats.capHours * 0.1 * stats.perBookedHour)} amountLabel="плюс к выручке" />
          </ActionList>
        </Section>
      </div>
    </div>
  </div>;
}
