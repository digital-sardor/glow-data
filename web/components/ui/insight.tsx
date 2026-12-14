import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { Icon, type IconName } from ".";
import "./admin.css";

/* UI kit v9 · детали панели владельца сервиса: ряд показателей, воронка, когорты, доли, лента событий,
   статус подписки, «здоровье» кабинета, доска по статусам, шаги активации. Один вариант каждой сущности. */

export type StripItem = { label: string; value: ReactNode; unit?: string; note?: ReactNode; tone?: "good" | "warn" | "bad"; href?: string };

/** Ряд показателей одной полосой: на телефоне по два, шире — все в ряд. Ссылка ведёт к списку за числом. */
export function KpiStrip({ items, label }: { items: StripItem[]; label: string }) {
  // data-layout-ok: полоса — одна составная группа (как .seg): ячейки-ссылки делят общую линию 1px, это не две кнопки рядом.
  return <dl className="kpi-strip" data-layout-ok="" aria-label={label} style={{ "--strip-n": items.length } as CSSProperties}>
    {items.map(item => {
      const body = <>
        <dt>{item.label}</dt>
        <dd>
          <span className="strip-value">{item.value}{item.unit && <span className="unit"> {item.unit}</span>}</span>
          {item.note && <span className="strip-note" data-tone={item.tone}>{item.note}</span>}
        </dd>
      </>;
      return item.href
        ? <Link key={item.label} className="strip-cell" href={item.href} prefetch={false}>{body}</Link>
        : <div key={item.label}>{body}</div>;
    })}
  </dl>;
}

/** Воронка: каждый шаг — сколько дошло, доля от начала и сколько потеряли на шаге. Самый большой провал помечен. */
export function Funnel({ steps, label }: { steps: { label: string; value: number }[]; label: string }) {
  const first = steps[0]?.value || 1;
  const drops = steps.map((step, index) => index === 0 ? 0 : steps[index - 1].value - step.value);
  const worst = Math.max(...drops);
  // «Больше всего» — только если провал один; при равенстве метка ничего не говорит.
  const unique = drops.filter(drop => drop === worst).length === 1;
  return <ol className="funnel" aria-label={label}>
    {steps.map((step, index) => <li key={step.label}>
      <div className="funnel-head"><span>{step.label}</span><span><b>{step.value}</b> · {Math.round(step.value / first * 100)}&nbsp;%</span></div>
      <div className="funnel-bar" aria-hidden="true"><i style={{ width: `${step.value / first * 100}%`, animationDelay: `${index * 45}ms` }} /></div>
      {index > 0 && drops[index] > 0 && <span className="funnel-drop" data-tone={unique && drops[index] === worst ? "warn" : undefined}>
        −{drops[index]} на этом шаге{unique && drops[index] === worst ? " · больше всего" : ""}</span>}
    </li>)}
  </ol>;
}

/** Сетка когорт: строка — месяц регистрации, столбец — неделя после неё, клетка — доля ещё активных. */
export function CohortGrid({ rows, columns, label }: { rows: { label: string; size: number; values: number[] }[]; columns: number; label: string }) {
  const level = (value: number) => value >= 90 ? 5 : value >= 75 ? 4 : value >= 60 ? 3 : value >= 40 ? 2 : 1;
  return <div className="cohort-wrap">
    <table className="cohort" aria-label={label}>
      <thead><tr><th scope="col">Месяц</th>{Array.from({ length: columns }, (_, i) => <th key={i} scope="col">{i === 0 ? "1 нед" : i + 1}</th>)}</tr></thead>
      <tbody>{rows.map(row => <tr key={row.label}>
        <th scope="row">{row.label} <span className="muted">· {row.size}</span></th>
        {Array.from({ length: columns }, (_, i) => {
          const value = row.values[i];
          return value === undefined ? <td key={i} aria-label="ещё нет данных" /> : <td key={i} data-l={level(value)}>{value}</td>;
        })}
      </tr>)}</tbody>
    </table>
  </div>;
}

/** Доли: подпись, полоса, процент. Для «кто пользуется функцией». */
export function Shares({ rows, label }: { rows: { label: ReactNode; value: number; key: string }[]; label: string }) {
  return <ul className="shares" aria-label={label}>
    {rows.map(row => <li key={row.key}>
      <span className="shares-label">{row.label}</span>
      <span className="shares-bar" aria-hidden="true"><i style={{ width: `${row.value}%` }} /></span>
      <span className="shares-value">{row.value}&nbsp;%</span>
    </li>)}
  </ul>;
}

/** Лента событий: значок, что случилось, когда. Тон — смысл (деньги пришли, блокировка), не украшение. */
export function EventFeed({ items, label }: { items: { when: string; icon: IconName; text: ReactNode; tone?: "good" | "accent" | "bad" | "neutral" }[]; label: string }) {
  return <ul className="feed" aria-label={label}>
    {items.map((item, index) => <li key={index} data-tone={item.tone}>
      <span className="feed-mark" aria-hidden="true"><Icon name={item.icon} /></span>
      <div><p className="feed-text">{item.text}</p><p className="feed-when">{item.when}</p></div>
    </li>)}
  </ul>;
}

export type SubState = "trial" | "active" | "overdue" | "cancelled" | "blocked";
const SUB_LABEL: Record<SubState, string> = { trial: "Пробный", active: "Оплачен", overdue: "Просрочен", cancelled: "Отменён", blocked: "Вход закрыт" };

/** Статус подписки: точка цвета смысла и слово; дата — мелко рядом («до 24.12»). */
export function SubStatus({ state, until }: { state: SubState; until?: string }) {
  return <span className="sub" data-state={state}><span className="sub-dot" aria-hidden="true" />{SUB_LABEL[state]}{until && <small>{until}</small>}</span>;
}

const HEALTH_LABEL = { good: "Работает", watch: "Притих", risk: "Под риском" } as const;
/** «Здоровье» кабинета: три деления и слово. Считается из последней активности, приёмов и оплаты. */
export function Health({ value }: { value: keyof typeof HEALTH_LABEL }) {
  return <span className="health" data-h={value}><i aria-hidden="true"><b /><b /><b /></i>{HEALTH_LABEL[value]}</span>;
}

/** Доска по статусам: на телефоне колонки листаются вбок внутри доски, на ноутбуке стоят рядом. */
export function StatusBoard({ columns, label, limit = 6 }: { columns: { key: string; label: string; items: ReactNode[]; /** Куда ведёт «Ещё N». */ more?: string }[]; label: string;
  /** Сколько карточек показать в колонке; остальные — строкой «Ещё N» (длинная колонка «Оплатил» не растягивает доску). */ limit?: number }) {
  return <div className="board" role="list" aria-label={label} style={{ "--board-n": columns.length } as CSSProperties}>
    {columns.map(column => <section key={column.key} className="board-col" role="listitem" aria-label={`${column.label}: ${column.items.length}`}>
      <h3 className="board-col-head"><span>{column.label}</span><span className="count">{column.items.length}</span></h3>
      {column.items.slice(0, limit)}
      {column.items.length > limit && (column.more
        ? <Link className="board-more" href={column.more} prefetch={false} aria-label={`Ещё ${column.items.length - limit} · ${column.label}`}>Ещё {column.items.length - limit}</Link>
        : <p className="board-more">Ещё {column.items.length - limit} — в таблице</p>)}
    </section>)}
  </div>;
}

/** Карточка на доске: имя, откуда, следующее действие с датой. */
export function BoardCard({ title, sub, next, due, href }: { title: string; sub: ReactNode; /** Нет шага — строки нет (не «Следующий шаг не задан» в каждой карточке). */ next?: ReactNode; due?: "today" | "late"; href?: string }) {
  const body = <><h3>{title}</h3><p>{sub}</p>{next && <span className="board-next" data-due={due}><Icon name="clock" />{next}</span>}</>;
  return href ? <Link className="board-card" href={href} prefetch={false}>{body}</Link> : <article className="board-card">{body}</article>;
}

/** Шаги активации кабинета с датами. Не пройденный шаг — серым, без даты. */
export function Steps({ items, label }: { items: { label: string; date: string | null }[]; label: string }) {
  return <ol className="steps" aria-label={label}>
    {items.map(item => <li key={item.label} data-done={item.date ? "" : undefined}>
      <span className="steps-mark" aria-hidden="true">{item.date && <Icon name="check" />}</span>
      <span>{item.label}</span>
      {item.date ? <time>{item.date}</time> : <span className="small muted">ещё нет</span>}
    </li>)}
  </ol>;
}

/* ---------- очередь 2 (D-053, AK2) ---------- */

/** Текст в одну строку с многоточием; полностью — во всплывающей подсказке. Для длинных названий в ячейках таблицы.
    data-layout-ok: обрезка здесь сознательная — полный текст в title, а перенос по буквам ломает строку таблицы. */
export function Clip({ text, strong }: { text: string; strong?: boolean }) {
  return <span className="clip" data-strong={strong ? "" : undefined} title={text} data-layout-ok="">{text}</span>;
}

/** Цель со шкалой: сколько есть, сколько надо, отметка «где должны быть сегодня» по ходу месяца. */
export function Goal({ label, value, target, format = v => v.toLocaleString("ru-RU"), unit, pace, note }: {
  label: string; value: number; target: number; format?: (value: number) => string; unit?: string;
  /** Доля месяца, что уже прошла (0–1): отметка на шкале — сколько должно быть к сегодняшнему дню. */ pace?: number; note?: ReactNode;
}) {
  const share = Math.min(1, value / (target || 1));
  const ahead = pace === undefined || share >= pace;
  return <div className="goal" data-ahead={ahead ? "" : undefined}>
    <div className="goal-head"><span>{label}</span><span><b>{format(value)}</b> из {format(target)}{unit ? ` ${unit}` : ""}</span></div>
    <div className="goal-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={target} aria-valuenow={value}>
      <i style={{ width: `${share * 100}%` }} />
      {pace !== undefined && <b className="goal-pace" style={{ left: `${pace * 100}%` }} title="Где нужно быть сегодня" />}
    </div>
    {note && <p className="goal-note">{note}</p>}
  </div>;
}

/** Расход лимита: сколько занято из доступного. Тон — по заполнению: до 70 % спокойно, до 90 % — внимание, дальше — плохо. */
export function Meter({ label, used, limit, unit, note }: { label: string; used: number; limit: number; unit: string; note?: ReactNode }) {
  const share = used / (limit || 1);
  const tone = share >= 0.9 ? "bad" : share >= 0.7 ? "warn" : undefined;
  const num = (v: number) => v.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
  return <div className="meter" data-tone={tone}>
    <div className="goal-head"><span>{label}</span><span><b>{num(used)}</b> из {num(limit)} {unit} · {Math.round(share * 100)}&nbsp;%</span></div>
    <div className="goal-bar" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={used}><i style={{ width: `${Math.min(1, share) * 100}%` }} /></div>
    {note && <p className="goal-note">{note}</p>}
  </div>;
}

/** Утренняя сводка: один абзац простыми словами — что изменилось со вчера и что важно сегодня. */
export function Brief({ when, children }: { when: string; children: ReactNode }) {
  return <section className="brief" aria-label="Утренняя сводка"><p className="brief-when">{when}</p><p className="brief-text">{children}</p></section>;
}

/** Готовый текст для косметолога: повод, сам текст (как его увидит адресат), куда отправить. */
export function Template({ title, reason, text, actions }: { title: string; reason?: ReactNode; text: ReactNode; actions: ReactNode }) {
  return <article className="tpl">
    <header className="tpl-head"><b>{title}</b>{reason && <span>{reason}</span>}</header>
    <p className="tpl-text">{text}</p>
    <div className="row">{actions}</div>
  </article>;
}

/** Причины оценки: короткий список «почему так» — каждая строка с тоном смысла. */
export function Reasons({ items, label }: { items: { text: ReactNode; tone?: "good" | "warn" | "bad" }[]; label: string }) {
  return <ul className="reasons" aria-label={label}>
    {items.map((item, index) => <li key={index} data-tone={item.tone}><span className="reasons-dot" aria-hidden="true" />{item.text}</li>)}
  </ul>;
}

/** Было → стало: что поменялось в записи журнала. */
export function Diff({ rows, label }: { rows: { field: string; before: ReactNode; after: ReactNode }[]; label: string }) {
  return <table className="diff" aria-label={label}>
    <thead><tr><th scope="col">Поле</th><th scope="col">Было</th><th scope="col">Стало</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.field}><th scope="row">{row.field}</th><td><del>{row.before}</del></td><td><ins>{row.after}</ins></td></tr>)}</tbody>
  </table>;
}
