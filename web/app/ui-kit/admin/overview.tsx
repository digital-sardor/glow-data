import { ActionLink, Button, PageHeader, Section } from "../../../components/ui";
import { ActionItem, ActionList } from "../../../components/ui/cards";
import { LineChart } from "../../../components/ui/charts";
import { Funnel, Health, KpiStrip } from "../../../components/ui/insight";
import {
  ACTIVE, CABINETS, DEBT, FUNNEL, INBOX, INCOME, LEADS, MONTHS, MRR, PRICE, SIGNUPS, TODAY, WEEKS, daysSince, debtors, mln, money, paying, plural,
  silentCabinets, trialsEnding,
} from "./data";

/* Эскиз «Обзор»: за пять секунд — что сделать сегодня (слева) и сколько сервис зарабатывает (справа).
   Ниже одна полоса показателей; рост, воронка и «замолчали» — ниже сгиба, тише. */

export const href = (key: string) => `/ui-kit/admin/${key}`;

export function OverviewSketch() {
  const todos = [
    ...trialsEnding.map(item => ({
      key: item.id, icon: "clock" as const, tone: "accent" as const, title: item.owner,
      reason: <>Пробный {item.tier === "pro" ? "Pro " : ""}кончается {daysSince(item.paidUntil!) >= 0 ? "сегодня" : daysSince(item.paidUntil!) === -1 ? "завтра" : `через ${-daysSince(item.paidUntil!)} дня`} · {item.clients} {plural(item.clients, "клиентка", "клиентки", "клиенток")}, {item.visits30} {plural(item.visits30, "приём", "приёма", "приёмов")}</>,
      amount: PRICE[item.tier], amountLabel: "в месяц, если продлит", action: <Button size="sm" icon="send">Написать</Button>,
    })),
    ...debtors.map(item => ({
      key: item.id, icon: "debt" as const, tone: "bad" as const, title: item.owner,
      reason: <>{item.name}: оплата просрочена на {daysSince(item.paidUntil!)} {plural(daysSince(item.paidUntil!), "день", "дня", "дней")}</>,
      amount: PRICE[item.tier], amountLabel: "долг", action: <Button size="sm" icon="send">Напомнить</Button>,
    })),
    ...LEADS.filter(lead => lead.due === TODAY && lead.stage !== "trial").map(lead => ({
      key: lead.id, icon: "tag" as const, tone: "neutral" as const, title: lead.name,
      reason: <>Лид · {lead.next}{lead.note ? ` · ${lead.note}` : ""}</>, amount: undefined, amountLabel: undefined,
      action: <ActionLink href={href("sales")} size="sm" variant="ghost">Открыть</ActionLink>,
    })),
  ];
  const fresh = INBOX.filter(item => item.state === "new").length;
  const shown = todos.slice(0, 5), more = todos.length - shown.length + (fresh ? 1 : 0);
  const active7 = CABINETS.filter(item => daysSince(item.lastActive) < 7 && item.state !== "blocked").length;
  const pro = paying.filter(item => item.tier === "pro").length;
  const trials = CABINETS.filter(item => item.state === "trial").length;
  const newMonth = CABINETS.filter(item => item.registered >= "2026-11-01").length;
  const risk = silentCabinets.filter(item => item.state !== "trial").sort((a, b) => daysSince(b.lastActive) - daysSince(a.lastActive));
  const nov = INCOME.at(-1)!;

  return <div className="page">
    <PageHeader title="Обзор" subtitle="Вторник, 24 ноября" />
    <div className="adm-cols">
      <Section className="adm-span-rows" title="Сегодня" icon="plan" count={todos.length + (fresh ? 1 : 0)} description="Кому написать и что ответить — по важности" flush>
        <div style={{ padding: "0 18px 4px" }}><ActionList label="Дела на сегодня">
          {shown.map(({ key, ...item }) => <ActionItem key={key} {...item} />)}
          {fresh > 0 && <ActionItem icon="send" tone="accent" title={`${fresh} ${plural(fresh, "новое сообщение", "новых сообщения", "новых сообщений")}`}
            reason="Из «Написать разработчику»: партии, перенос клиенток, «Финансы»" action={<ActionLink href={href("inbox")} size="sm" variant="ghost">Открыть</ActionLink>} />}
        </ActionList></div>
        {more > 1 && <p className="small muted" style={{ padding: "0 18px 16px" }}>Ещё {more - 1} — в «Продажах» и «Кабинетах»</p>}
      </Section>

      <Section className="adm-first-narrow" title="Деньги" icon="finance" action={<ActionLink href={href("billing")} size="sm" variant="ghost" icon="arrow-right">Оплаты</ActionLink>}>
        <dl className="money-head">
          <dt>Регулярный доход в месяц</dt>
          <dd><p className="money-big">{money(MRR)}<span className="unit"> сум</span></p></dd>
        </dl>
        <p className="money-line">
          <span>Получено в ноябре <b>{mln(nov)} млн</b></span>
          <span>Долги <b>{mln(DEBT)} млн</b> · {debtors.length} {plural(debtors.length, "кабинет", "кабинета", "кабинетов")}</span>
        </p>
        <div className="adm-wide-only"><LineChart labels={MONTHS} unit="млн сум" height={180} partialLast caption="Получено по месяцам, ноябрь ещё идёт"
          series={[{ label: "Получено", color: "var(--s1)", area: true, values: INCOME }]} /></div>
      </Section>
      <Section title="Замолчали" icon="warn" count={risk.length} description="Работали, а теперь не заходят" flush>
        <ul className="list">{risk.slice(0, 3).map(item => <li key={item.id}>
          <a className="lrow" href={href("cabinet")}>
            <span className="lrow-main"><span className="lrow-title">{item.owner}</span><span className="lrow-sub">{item.name} · не заходит {daysSince(item.lastActive)} {plural(daysSince(item.lastActive), "день", "дня", "дней")}</span></span>
            <span className="lrow-end"><Health value={item.health} /></span>
          </a>
        </li>)}</ul>
      </Section>
    </div>

    <KpiStrip label="Сервис сейчас" items={[
      { label: "Кабинетов", value: CABINETS.length, note: `+${newMonth} за ноябрь`, tone: "good", href: href("cabinets") },
      { label: "Работали за 7 дней", value: active7, note: `${Math.round(active7 / CABINETS.length * 100)} % всех`, href: href("cabinets") },
      { label: "Платят", value: paying.length, note: `Pro ${pro} · Базовая ${paying.length - pro}`, href: href("billing") },
      { label: "На пробном", value: trials, note: `${trialsEnding.length} кончаются за 3 дня`, tone: trialsEnding.length ? "warn" : undefined, href: href("sales") },
      { label: "Лиды в работе", value: LEADS.filter(lead => lead.stage === "new" || lead.stage === "demo").length, note: `${LEADS.filter(lead => lead.due === TODAY).length} ждут ответа сегодня`, href: href("sales") },
    ]} />

    <div className="adm-cols adm-cols-even">
      <Section title="Рост" icon="line" description="Новые и работающие кабинеты по неделям">
        <LineChart labels={WEEKS} unit="кабинетов" whole height={200} partialLast caption="Кабинеты по неделям, последняя неделя идёт"
          series={[
            { label: "Работали за неделю", color: "var(--s1)", values: ACTIVE },
            { label: "Зарегистрировались", color: "var(--s3)", values: SIGNUPS },
          ]} />
      </Section>
      <Section title="Активация" icon="plan" description="Из всех, кто зарегистрировался за полгода">
        <Funnel steps={FUNNEL} label="Воронка активации" />
      </Section>
    </div>

  </div>;
}
