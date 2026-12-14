import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Icon } from ".";
import "./v9.css";

/* UI kit v9 · время: сетка недели, лента дня, месяц загрузки.
   Только разметка и токены; данные приходят из модуля расписания (web/features/schedule). */

export type SlotState = "done" | "now" | "next" | "planned" | "free";
export type TimeItem = {
  id: string;
  /** «11:30» */
  start: string;
  minutes: number;
  title: string;
  sub?: string;
  state?: SlotState;
  href?: string;
  /** Метка справа: «Долг 350 000», «Не подтвердила». */
  note?: ReactNode;
  tone?: "warn" | "bad";
};
export type WeekDay = {
  key: string;
  /** «Вт» */
  weekday: string;
  /** «24 ноября» */
  date: string;
  today?: boolean;
  outsideHours?: boolean;
  /** Причина нерабочего дня: «Выходной», «Отпуск». */
  off?: string;
  /** Рабочие часы дня, «10:00»–«19:00». */
  hours?: [string, string];
  items: TimeItem[];
  /** Сводка дня: «3 записи · свободно 4 ч». */
  summary?: string;
  /** Переход на день (заголовок дня становится ссылкой). */
  href?: string;
};

export const toMinutes = (time: string) => { const [h, m] = time.split(":").map(Number); return h * 60 + (m || 0); };
/** Время суток; за полночь — снова с 00:00 (смотрите `pastMidnight`). */
export const toTime = (minutes: number) => { const m = ((minutes % 1440) + 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`; };
const pastMidnight = (start: string, minutes: number) => toMinutes(start) + minutes > 1440;
export function durationText(minutes: number) {
  const h = Math.floor(minutes / 60), m = minutes % 60;
  return h && m ? `${h} ч ${m} мин` : h ? `${h} ч` : `${m} мин`;
}

const stateLabel: Record<SlotState, string> = { done: "Завершён", now: "Сейчас", next: "Следующая", planned: "Записана", free: "Свободно" };

function ItemBody({ item }: { item: TimeItem }) {
  const end = toTime(toMinutes(item.start) + item.minutes);
  const late = pastMidnight(item.start, item.minutes);
  return <>
    <span className="wk-item-time"><b>{item.start}</b><small>–{end}{late && <span className="wk-next-day" title="следующего дня">+1</span>}</small></span>
    <span className="wk-item-main"><b>{item.title}</b>{item.sub && <small>{item.sub}</small>}</span>
    {item.note && <span className="wk-item-note" data-tone={item.tone}>{item.note}</span>}
    <span className="visually-hidden">{late ? "Конец следующего дня. " : ""}{stateLabel[item.state ?? "planned"]}</span>
  </>;
}

function ItemLink({ item, style }: { item: TimeItem; style?: CSSProperties }) {
  const props = { className: "wk-item", "data-state": item.state ?? "planned", style };
  return item.href ? <Link prefetch={false} href={item.href} {...props}><ItemBody item={item} /></Link> : <div {...props}><ItemBody item={item} /></div>;
}

/** Пересекающиеся записи встают рядом: каждой — своя дорожка внутри группы пересечений. */
function lanes(items: TimeItem[]) {
  const sorted = [...items].sort((a, b) => toMinutes(a.start) - toMinutes(b.start));
  const out: { item: TimeItem; lane: number; lanes: number }[] = [];
  let group: typeof out = [], ends: number[] = [], groupEnd = -1;
  const close = () => { const count = ends.length || 1; for (const entry of group) entry.lanes = count; out.push(...group); group = []; ends = []; };
  for (const item of sorted) {
    const start = toMinutes(item.start), end = start + item.minutes;
    if (start >= groupEnd) close();
    let lane = ends.findIndex(value => value <= start);
    if (lane === -1) { lane = ends.length; ends.push(end); } else ends[lane] = end;
    group.push({ item, lane, lanes: 1 });
    groupEnd = Math.max(groupEnd, end);
  }
  close();
  return out;
}

/** Неделя. Ноутбук (контейнер от 760 px) — сетка по часам; телефон — дни списком, нерабочие свёрнуты в строку. */
export function WeekGrid({ days, from, to, caption }: { days: WeekDay[]; from: number; to: number; caption: string }) {
  const span = (to - from) * 60;
  const pos = (start: string, minutes: number, lane = 0, lanes = 1): CSSProperties => {
    const top = Math.max(0, toMinutes(start) - from * 60), end = Math.min(span, toMinutes(start) - from * 60 + minutes);
    return { ["--top" as string]: `${(top / span) * 100}%`, ["--h" as string]: `${(Math.max(15, end - top) / span) * 100}%`,
      ["--lane" as string]: lane, ["--lanes" as string]: lanes };
  };
  const hours = Array.from({ length: to - from + 1 }, (_, index) => from + index);
  return <div className="wk-wrap"><div className="wk" role="group" aria-label={caption} style={{ ["--rows" as string]: to - from } as CSSProperties}>
    <div className="wk-hours" aria-hidden="true">{hours.map(hour => <span key={hour} style={{ ["--top" as string]: `${((hour - from) / (to - from)) * 100}%` } as CSSProperties}>{hour}:00</span>)}</div>
    {days.map(day => <section key={day.key} className="wk-day" data-off={day.off ? "" : undefined} data-outside-hours={day.outsideHours || undefined} data-today={day.today ? "" : undefined} aria-label={`${day.weekday}, ${day.date}`}>
      <header className="wk-day-head">
        {day.href
          ? <Link prefetch={false} href={day.href} className="wk-day-name wk-day-link"><b>{day.weekday}</b><span>{day.date}</span>{day.today && <span className="wk-today">сегодня</span>}</Link>
          : <span className="wk-day-name"><b>{day.weekday}</b><span>{day.date}</span>{day.today && <span className="wk-today">сегодня</span>}</span>}
        <span className="wk-day-sum">{day.off ?? day.summary}</span>
      </header>
      {!day.off && <ol className="wk-col">
        {day.hours && <li className="wk-work" aria-hidden="true" style={pos(day.hours[0], toMinutes(day.hours[1]) - toMinutes(day.hours[0]))} />}
        {lanes(day.items).map(({ item, lane, lanes }) => <li key={item.id} className="wk-slot" data-lanes={lanes > 1 ? "" : undefined} style={pos(item.start, item.minutes, lane, lanes)}><ItemLink item={item} /></li>)}
      </ol>}
    </section>)}
  </div></div>;
}

/** Лента дня: записи и свободные окна по порядку, высота растёт с длительностью. Линия «сейчас» — между прошедшим и будущим. */
export function DayTimeline({ items, now, label, emptyAction }: { items: TimeItem[]; now?: string; label: string; emptyAction?: ReactNode }) {
  if (!items.length) return <div className="tl-empty"><p>Записей нет — весь день свободен.</p>{emptyAction}</div>;
  const nowAt = now ? toMinutes(now) : null;
  const nowIndex = nowAt === null ? -1 : items.findIndex(item => toMinutes(item.start) + item.minutes > nowAt);
  return <ol className="tl" aria-label={label}>
    {items.map((item, index) => {
      const end = toTime(toMinutes(item.start) + item.minutes);
      const style = { ["--min" as string]: item.minutes } as CSSProperties;
      return <li key={item.id} className="tl-row" data-state={item.state ?? "planned"} style={style}>
        {index === nowIndex && nowAt !== null && toMinutes(item.start) > nowAt && <span className="tl-now" aria-label={`Сейчас ${now}`}><b>{now}</b></span>}
        <span className="tl-time"><b>{item.start}</b><small>{end}</small></span>
        <span className="tl-rail" aria-hidden="true"><i /></span>
        {item.state === "free"
          ? <div className="tl-free">{item.href ? <Link prefetch={false} href={item.href}><b>{item.title}</b><small>{item.sub}</small><Icon name="plus" /></Link> : <span><b>{item.title}</b><small>{item.sub}</small></span>}</div>
          : <ItemLink item={item} />}
      </li>;
    })}
  </ol>;
}

export type MonthDay = { bookings?: number; outsideHours?: boolean; selected?: boolean; date: string; day: number; off?: boolean; today?: boolean; load: number; outside?: boolean; title?: string;
  /** Переход на день: вся клетка становится ссылкой. */ href?: string };

/** Месяц загрузки: клетка дня с полосой загрузки; нерабочие — штриховкой. */
export function MonthLoad({ days, caption, weekdays = ["пн", "вт", "ср", "чт", "пт", "сб", "вс"] }: { days: MonthDay[]; caption: string; weekdays?: string[] }) {
  return <div className="ml" role="group" aria-label={caption}>
    <div className="ml-head" aria-hidden="true">{weekdays.map(day => <span key={day}>{day}</span>)}</div>
    <ol className="ml-grid">
      {days.map(day => <li key={day.date} className="ml-day" data-off={day.off ? "" : undefined} data-today={day.today ? "" : undefined} data-outside={day.outside ? "" : undefined}
        data-selected={day.selected || undefined} data-outside-hours={day.outsideHours || undefined}
        title={day.title} style={{ ["--load" as string]: Math.min(1, day.load) } as CSSProperties}>
        {day.href && !day.outside
          ? <Link prefetch={false} href={day.href} className="ml-link" aria-current={day.today ? "date" : undefined} aria-label={day.title}>
            <b>{day.day}</b>
            {!!day.bookings && <span className="ml-count" aria-hidden="true">{day.bookings}</span>}
            {!day.off && <span className="ml-bar" aria-hidden="true"><i /></span>}
          </Link>
          : <><b>{day.day}</b>{!day.off && !day.outside && <span className="ml-bar" aria-hidden="true"><i /></span>}<span className="visually-hidden">{day.title}</span></>}
      </li>)}
    </ol>
  </div>;
}
