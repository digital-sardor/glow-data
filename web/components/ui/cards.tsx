import type { ReactNode } from "react";
import Link from "next/link";
import { AppointmentCountdown } from "./appointment-countdown";
import { Avatar, FitMoney, Icon, type IconName } from ".";
import "./v9.css";

/* UI kit v9 · карточки, которые просят действия: действие с суммой, подсказка Советника, «Сейчас», плитка показателя,
   закрытая карточка Pro. Один вариант каждой сущности — новые экраны собираются только из них. */

export type ActionTone = "accent" | "good" | "warn" | "bad" | "neutral" | "birthday";

/** Список действий с суммой («План дня», «Вернуть»). Строки внутри одной карточки, без вложенных карточек. */
export function ActionList({ children, label }: { children: ReactNode; label: string }) {
  return <ul className="action-list" aria-label={label}>{children}</ul>;
}

/** Строка действия: знак, что сделать, почему, сумма справа и кнопка. Сумма — ожидаемая, подпись говорит какая. */
export function ActionItem({ icon, tone = "accent", title, reason, amount, amountLabel, action, secondary, done, meta, person, photoId, thumbHash }: {
  icon: IconName; tone?: ActionTone; title: ReactNode; reason: ReactNode;
  amount?: number; amountLabel?: string;
  /** Главная кнопка строки: «Написать», «Записать». */ action?: ReactNode;
  /** Тихие действия: «Через неделю», «Не беспокоить». */ secondary?: ReactNode;
  done?: ReactNode; meta?: ReactNode; person?: string; photoId?: string | null; thumbHash?: string | null;
}) {
  return <li className="action-item" data-tone={tone} data-done={done ? "" : undefined}>
    <span className="action-mark" aria-hidden="true" data-person={person ? "" : undefined}>
      {person && <Avatar name={person} photoId={photoId} thumbHash={thumbHash} />}
      <span className="action-kind"><Icon name={done ? "check" : icon} weight="duotone" /></span>
    </span>
    <div className="action-body">
      <p className="action-title">{title}</p>
      <p className="action-reason">{reason}</p>
      {meta && <div className="action-meta">{meta}</div>}
    </div>
    {amount !== undefined && <p className="action-sum"><span className="money">{amount.toLocaleString("ru-RU")}<span className="unit"> сум</span></span>{amountLabel && <small>{amountLabel}</small>}</p>}
    {(action || secondary || done) && <div className="action-do">{done ? <span className="action-done">{done}</span> : <>{action}{secondary}</>}</div>}
  </li>;
}

/** Подсказка Советника: одно наблюдение с числом и одно действие. Тон — смысл, а не украшение. */
export function AdviceCard({ icon = "sparkle", tone = "accent", title, children, action, source }: {
  icon?: IconName; tone?: ActionTone; title: string; children: ReactNode; action?: ReactNode;
  /** Откуда цифра: «по 412 визитам за год». */ source?: string;
}) {
  return <article className="advice" data-tone={tone}>
    <header className="advice-head"><span className="advice-mark" aria-hidden="true"><Icon name={icon} /></span><h3>{title}</h3></header>
    <p className="advice-text">{children}</p>
    {(action || source) && <footer className="advice-foot">{source && <small>{source}</small>}{action}</footer>}
  </article>;
}

/** «Сейчас»: текущая или следующая клиентка крупно, главное о ней и одна кнопка. */
export function NowCard({ when, status, name, service, facts, action, aside, wait, photoId, thumbHash, clientHref }: {
  /** «11:30–12:30» */ when: string;
  /** «Через 5 минут», «Идёт · 20 из 60 мин» */ status: string;
  name: string; service: ReactNode;
  facts: { icon: IconName; text: ReactNode; tone?: "warn" | "accent" | "good" | "bad" }[];
  action: ReactNode; aside?: ReactNode; wait?: number; photoId?: string | null; thumbHash?: string | null; clientHref?: string;
}) {
  return <section className="now-card" aria-label={`Сейчас: ${name}`}>
    <div className="now-top"><span className="now-when"><Icon name="clock" />{when}</span>
      {wait && wait > 0 ? <AppointmentCountdown minutes={wait} initial={status} /> : <span className="now-status">{status}</span>}
    </div>
    <div className="now-person"><Avatar name={name} size="lg" photoId={photoId} thumbHash={thumbHash} />
      <div className="now-who">
        <h2>{clientHref ? <Link href={clientHref} prefetch={false} className="now-client-link">{name}</Link> : name}</h2>
        <p>{service}</p>
      </div>
      {clientHref && <Icon name="chevron-right" className="now-open-client" />}
    </div>
    <ul className="now-facts">{facts.map((fact, index) => <li key={index} data-tone={fact.tone}><Icon name={fact.icon} /><span>{fact.text}</span></li>)}</ul>
    <div className="now-do">{action}{aside}</div>
  </section>;
}

/** Плитка показателя (тот же .kpi, что в «Финансах»): подпись, значение, сравнение словами. */
export function KpiTile({ label, money, value, unit, delta, good, note, noteTone, dot, lead }: {
  label: string; money?: number; value?: string; unit?: string;
  /** «+4 п. к октябрю» */ delta?: string; good?: boolean; note?: ReactNode; noteTone?: "warn"; dot?: string;
  /** Главная плитка ряда (одна на ряд): число крупнее, мягкая заливка. */ lead?: boolean;
}) {
  return <div className="kpi" data-lead={lead ? "" : undefined}>
    <dt>{dot && <span className="kpi-dot" style={{ background: dot }} />}{label}</dt>
    <dd>
      <p className="kpi-value">{money !== undefined ? <FitMoney value={money} rounded /> : <>{value}{unit && <span className="unit"> {unit}</span>}</>}</p>
      {delta && <p className="kpi-delta" data-good={good === undefined ? undefined : String(good)}>
        {good !== undefined && <Icon name={good ? "arrow-up-right" : "arrow-down-right"} />}{delta}</p>}
      {note && <p className="kpi-note" data-tone={noteTone}>{note}</p>}
    </dd>
  </div>;
}

/** Закрытая карточка Pro: настоящая цифра кабинета, что за ней стоит и как открыть. Не прячет данные — объясняет пользу. */
export function ProLock({ title, figure, unit, text, action }: {
  title: string;
  /** Настоящая цифра: «14», «18 450 000». */ figure: string; unit?: string;
  text: ReactNode; action: ReactNode; /** Больше не показывается: одна страница «Что даёт Pro» объясняет переключение. */ hint?: ReactNode;
}) {
  // Тихая строка, а не рекламная карточка (круг 4): название, число кабинета мелко, одна текстовая ссылка.
  return <section className="pro-lock" aria-label={`${title} — в Pro`}>
    <div className="pro-lock-main">
      <h3>{title} <span className="pro-tag">в Pro</span></h3>
      <p className="pro-lock-text">{text}: <span className="pro-lock-figure">{figure}</span>{unit && <span> {unit}</span>}</p>
    </div>
    <div className="pro-lock-do">{action}</div>
  </section>;
}

/** Момент успеха: знак рисуется линией, заголовок и итог. Для «Приём завершён» и «День закрыт». */
export function SuccessMark({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return <div className="success" role="status">
    <svg className="success-mark" viewBox="0 0 52 52" aria-hidden="true"><circle cx="26" cy="26" r="24" /><path d="M15.5 26.5 22.5 33.5 37 19" /></svg>
    <p className="success-title">{title}</p>
    {children && <div className="success-body">{children}</div>}
    {action}
  </div>;
}
