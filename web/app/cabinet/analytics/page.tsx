import { loadCabinetPage } from "../../../lib/session";
import { MonthPipeline } from "../../../components/analytics/pipeline";
import { monthPipeline, recordedCosts, nextWeek, type RecordedCosts, type WeekAvailability } from "../../../lib/analytics-operations";
import { ServiceRanking } from "../../../components/analytics/services";
import { Availability } from "../../../components/analytics/availability";
import decisions from "../../../components/analytics/decisions.module.css";
import { comparisonChange } from "../../../lib/comparison-change";
import { loadReportPage } from "../../../lib/report-page";
import styles from "./layout.module.css";
import { loadSlot } from "../../../features/tier/outlet";
import Link from "next/link";
import { BasicAnalytics } from "../../../features/tier/basic-analytics";
import { can, featureAccess } from "../../../lib/features";
import { Suspense } from "react";

import { ProfileButton } from "../../../components/ui/profile-menu";
import { ActionLink, Empty, FitMoney, Icon, Notice, PageHeader, Section, Tag } from "../../../components/ui";
import { ValueBars } from "../../../components/ui/charts";
import { Tabs } from "../../../components/ui/tabs";
import { MonthlyCharts } from "../../../components/analytics/charts";
import { ChartSwitch, Columns, Heat } from "../../../components/analytics/chart-switch";
import { PeriodPicker, RememberPeriod, RestorePeriod } from "../finances/period-picker";
import { notFound } from "next/navigation";
import { cleanPeriodQuery, PREF, readPrefs } from "../../../lib/prefs";
import { analyticsFor, LAPSED_DAYS, MIN_HYPOTHESIS, MIN_MONTH_VISITS, MIN_VISITS, periodTotals, RETURN_DAYS, type Analytics } from "../../../lib/analytics";
import { shareLabels } from "../../../lib/report-series";
import { compareCaption, compareRange, length, periodHref, rangeText, readPeriod, shiftPeriod, type PeriodState, type Range } from "../../../lib/periods";
import { businessClock, cabinet, dateText } from "../../../lib/practice";
import { fullNumber } from "../../../lib/money-format";

/* «Аналитика» (D-035): шесть вопросов косметолога о своём кабинете и ответы одной строкой под каждым графиком.
   Только чтение; все запросы — через cabinet(), общее ограничение кабинетом. Вывод не делается, если наблюдений мало. */

const BASE = "/cabinet/analytics";
const plural = (n: number, one: string, few: string, many: string) =>
  `${n.toLocaleString("ru-RU")} ${n % 10 === 1 && n % 100 !== 11 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? few : many}`;
const visitsText = (n: number) => plural(n, "визит", "визита", "визитов");
const clientsText = (n: number) => plural(n, "клиент", "клиента", "клиентов");
const sum = (value: number) => `${fullNumber(value)}\u00a0сум`;
// Суммы в тексте — целиком (слово владельца 23.11): «48 000 000 сум», а не «48 млн».
const mln = (value: number) => sum(value);
const pct = (part: number, whole: number) => whole ? Math.round((part / whole) * 100) : 0;
const one = (value: number) => value.toLocaleString("ru-RU", { maximumFractionDigits: 1 });

function Finding({ children, base, few }: { children: React.ReactNode; base?: React.ReactNode; few?: boolean }) {
  return <p className="an-finding" data-few={few ? "" : undefined}>
    <Icon name={few ? "info" : "sparkle"} /><span>{children}{base && <small>{base}</small>}</span>
  </p>;
}
const Few = ({ have, need, what = "визитов" }: { have: number; need: number; what?: string }) =>
  <Finding few base={`Сейчас ${have.toLocaleString("ru-RU")}, для вывода нужно хотя бы ${need} ${what}. Выберите период длиннее.`}>Данных мало — вывод не делаем.</Finding>;

async function AnalyticsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const access = await featureAccess("analytics");
  if (access === "hidden") notFound();
  if (access === "locked") {
    return <div className={`page ${styles.screen}`}>
      <PageHeader title="Аналитика" actions={<ProfileButton place="head" />} />
      <BasicAnalytics />
    </div>;
  }
  const [profit, expenses, capacity, gaps, schedule, forecast, retention] = await Promise.all([
    can("profit"), can("expenses"), can("capacity"), can("scheduleGaps"), can("schedule"), can("forecast"), can("retention")
  ]);
  const showCosts = profit && expenses;
  const showWeek = capacity && gaps && schedule;
  const requested = await searchParams;
  const head = await cabinet(async sql => {
    const [prefs, { day }, flexible] = await Promise.all([
      readPrefs(sql), businessClock(sql), can("flexibleComparison", sql),
    ]);
    const saved = prefs.get(PREF.analyticsPeriod);
    // Запоминание (D-043): голый адрес из меню открывает последний выбор периода в кабинете, на любом устройстве.
    const restored = Object.keys(requested).length === 0 && saved ? cleanPeriodQuery(saved) : "";
    const params = restored ? Object.fromEntries(new URLSearchParams(restored)) : requested;
    const [{ first, blank }] = await sql<{ first: string; blank: boolean }[]>`select
      coalesce(least((select min(visited_on) from glow.visits), (select min(recorded_on) from glow.payments),
        (select min(recorded_on) from glow.charges),
        ${showCosts ? sql`(select min(recorded_on) from glow.expenses),
          (select min(recorded_on) from glow.stock2_movements where visit_id is not null or kind in ('loss','count'))` : sql`null::date`}), glow.business_date())::text as first,
      not exists(select 1 from glow.visits) and not exists(select 1 from glow.charges)
        and not exists(select 1 from glow.payments)
        ${showCosts ? sql`and not exists(select 1 from glow.expenses)
          and not exists(select 1 from glow.stock2_movements where visit_id is not null or kind in ('loss','count'))` : sql``} as blank`;
    const read = readPeriod({ ...params, client: undefined }, day, first, "12m", flexible);
    return { day, first, blank, restored, saved, state: read.state, error: read.state ? null : read.error };
  });
  const { day: today, restored } = head;
  const picker = (state: PeriodState | null, cmp: Range | null) => <div className="period-bar">
    <RestorePeriod restored={restored} path="/cabinet/analytics" />
    <PeriodPicker base={BASE} today={today} first={head.first} state={state} compare={cmp} client={null}
      prev={state ? (() => { const s = shiftPeriod(state, -1, today); return s ? periodHref(s, {}, BASE) : null; })() : null}
      next={state ? (() => { const s = shiftPeriod(state, 1, today); return s ? periodHref(s, {}, BASE) : null; })() : null} />
    {state && <p className="period-caption" data-testid="compare-line">{compareCaption(state, cmp, today, true)}</p>}
    {state && <RememberPeriod prefKey={PREF.analyticsPeriod} saved={head.saved} query={periodHref(state, {}, BASE).split("?")[1] ?? ""} />}
  </div>;

  if (head.blank) return <div className={`page ${styles.screen}`}>
    <RestorePeriod restored={restored} path={BASE} />
    <PageHeader title="Аналитика" subtitle="Ответы о вашем кабинете по месяцам, дням и услугам" actions={<ProfileButton place="head" />} />
    {forecast && schedule && <MonthPipeline today={today} data={await cabinet(sql=>monthPipeline(sql,today))} />}
    {await loadSlot({ name: "analytics", context: { date: today, from: head.state?.from ?? today, to: head.state?.to ?? today, clientId: null } })}
    <section className="card"><Empty icon="bars" title="Аналитика появится после первых приёмов">
      Здесь будет видно, в какие месяцы и дни приходят чаще, какие процедуры берут дороже и кто возвращается. Считается по завершённым приёмам.
    </Empty></section>
  </div>;

  if (!head.state) return <div className={`page ${styles.screen}`}>
    <PageHeader title="Аналитика" subtitle="Ответы о вашем кабинете" actions={<ProfileButton place="head" />} />
    {picker(null, null)}
    <Notice error>{head.error ?? "Проверьте даты периода."}</Notice>
  </div>;

  const state = head.state;
  const cmp = compareRange(state);
  const load = async () => {
    const range = { from: state.from, to: state.to };
    const [main,outlook] = await Promise.all([
      loadAnalyticsBody({range,cmp,today,showCosts,showWeek,retention}),
      forecast && schedule && state.to === today ? cabinet(sql=>monthPipeline(sql,today)) : null,
    ]);
    return <>
      {outlook && <MonthPipeline today={today} data={outlook} />}
      {main}
      <Suspense fallback={<div aria-busy="true" aria-label="Готовим дополнительные показатели" />}>
        <AnalyticsExtras date={today} range={range} />
      </Suspense>
    </>;
  };
  return <div className={`page ${styles.screen}`}>
    <div className="an-toolbar">
      <PageHeader title="Аналитика" actions={<ProfileButton place="head" />} />
      {picker(state, cmp)}
    </div>
    {await load()}
  </div>;
}

// Выполняется после фиксации основного отчёта. Не держим открытой его транзакцию,
// пока рассчитываются рекомендации по последним четырём неделям.
const AnalyticsExtras = loadCabinetPage(async ({date,range}:{date:string;range:Range}) =>
  loadSlot({name:"analytics",context:{date,...range,clientId:null}})
);

function Result({ costs, previous, revenue, previousRevenue, range, cmp }: {
  costs: RecordedCosts; previous: RecordedCosts | null; revenue: number;
  previousRevenue: number; range: Range; cmp: Range | null;
}) {
  const total = (c: RecordedCosts) => c.materials + c.losses + c.expenses;
  const net = revenue - total(costs);
  const days = length(range);
  const perDay = cmp && length(cmp) !== days;
  const base = cmp && previous && (previous.entries || previousRevenue !== 0) ? previous : null;
  const change = (current: number, prior: number) => perDay && cmp
    ? Math.round(current / days - prior / length(cmp)) : current - prior;
  const delta = base ? change(net, previousRevenue - total(base)) : null;
  const parts = [
    ["Выручка", revenue, previousRevenue],
    ["Препараты", -costs.materials, -(base?.materials ?? 0)],
    ["Потери препаратов", -costs.losses, -(base?.losses ?? 0)],
    ["Расходы кабинета", -costs.expenses, -(base?.expenses ?? 0)],
  ] as const;
  const href = "/cabinet/finances?" + new URLSearchParams({p:"custom",...range,cmp:"off"}) + "#operations";
  return <details className={decisions.result} data-testid="period-result">
    <summary>
      <span>{net < 0 ? "Убыток" : net > 0 ? "Прибыль" : "Итог"} за период</span>
      <strong data-result={net < 0 ? "loss" : net > 0 ? "gain" : "flat"}>{sum(net)}</strong>
      {delta !== null && <span className={decisions.caption}>{delta === 0 ? "Без изменений" :
        `${delta>0?"+":""}${sum(delta)}`}{perDay && " в день"}</span>}
      <Icon name="chevron-down" />
    </summary>
    <div>
      <dl className={decisions.parts}>
        {parts.map(([label,n,prior])=>{
          const diff = change(n,prior);
          return <div key={label}><dt>{label}</dt><dd>{sum(n)}
            {base && <small>{diff===0 ? "Без изменений" : `${diff>0?"+":""}${sum(diff)}`}{perDay && " в день"}</small>}
          </dd></div>;
        })}
      </dl>
      {base && <p className={decisions.caption}>Под суммами показан вклад в изменение прибыли{perDay && " в среднем за день"}. Рост расходов уменьшает итог.</p>}
      <p className={decisions.caption}>Препараты учитываются при списании на визит. В расчёте только проведённые операции, без плановых расходов и авансов.</p>
      <Link prefetch={false} href={href}>Открыть операции за период</Link>
    </div>
  </details>;
}

async function loadAnalyticsBody({ range, cmp, today, showCosts, showWeek, retention }: {
  range: Range; cmp: Range | null; today: string; showCosts: boolean; showWeek: boolean; retention: boolean;
}) {
  const { data, now, before, costs, previous, week } = await cabinet(async sql => {
    const [data,before,costs,previous,week] = await Promise.all([
      analyticsFor(sql,range,today),cmp ? periodTotals(sql,cmp) : null,
      showCosts ? recordedCosts(sql,range) : null,
      showCosts && cmp ? recordedCosts(sql,cmp) : null,
      showWeek ? nextWeek(sql,today) : null,
    ]);
    return { data, now:data.totals, before, costs, previous, week };
  });
  const result = costs && <Result costs={costs} previous={previous} revenue={now.revenue}
    previousRevenue={before?.revenue ?? 0} range={range} cmp={cmp} />;
  // Один способ сравнения с «Финансами» (D-043): тот же отрезок сравнения, а при разной длине — в среднем за день.
  const cmpText = cmp ? `к ${rangeText(cmp, today, true)}` : null;
  const scale = cmp && length(cmp) !== length(range) ? { now: length(range), before: length(cmp) } : null;
  const cash = data.months.reduce((sum, month) => sum + month.cash, 0);
  if (data.visits === 0 && (data.movements > 0 || costs?.entries)) {
    const query = new URLSearchParams({ p: "custom", from: range.from, to: range.to, cmp: "off" });
    return <Section className="an-adjustments" title="Операции без приёмов" icon="finance"
      description="В этом периоде визитов не было. Платежи и исправления учитываются в день операции.">
      <dl className="an-amounts">
        <div><dt>Начисления с учётом исправлений</dt>
          <dd data-result={now.revenue < 0 ? "loss" : undefined}>{sum(now.revenue)}<DeltaLine currency now={now.revenue} before={before?.revenue??null} cmpText={cmpText} scale={scale} /></dd></div>
        <div><dt>Касса за вычетом возвратов</dt>
          <dd data-result={cash < 0 ? "loss" : undefined}>{sum(cash)}</dd></div>
      </dl>
      {result}
      {!result && <ActionLink href={`/cabinet/finances?${query}#operations`} size="sm" icon="arrow-right">Платежи за этот период</ActionLink>}
    </Section>;
  }
  if (data.visits === 0) return <section className="card"><Empty icon="bars" title="За этот период приёмов нет">Выберите период длиннее или «12 месяцев».</Empty></section>;

  return <>
    <Answers data={data} cash={cash} now={now} before={before} cmpText={cmpText} scale={scale} />
    {result}
    <Tabs deferInactive label="Разделы аналитики" tabs={[
      { id: "months", label: data.daily.length ? "По дням" : "Месяцы" }, { id: "prices", label: "Цены" }, { id: "month-part", label: "Дни месяца" },
      { id: "week", label: "Часы" }, { id: "people", label: "Клиенты" }, { id: "services", label: "Услуги" },
    ]}>
      {data.daily.length ? <DailyBlock data={data} /> : <MonthsBlock data={data} />}
      <PricesBlock data={data} />
      <MonthPartBlock data={data} />
      <WeekBlock data={data} upcoming={week} />
      <ClientsBlock data={data} today={today} retention={retention} />
      <ServicesBlock data={data} />
    </Tabs>
  </>;
}

type Totals = Awaited<ReturnType<typeof periodTotals>>;
type Scale = { now: number; before: number } | null;
function DeltaLine({ now, before, cmpText, empty, scale, currency }: { now: number | null; before: number | null; cmpText: string | null; empty?: boolean; currency?: boolean; scale: Scale }) {
  if (!cmpText) return null;
  // Прошлый период пуст: служебная строка «сравнить не с чем» в каждой плитке была шумом (D-036) — молчим.
  if (empty || before === null) return null;
  const baseline = scale && !currency && now !== null
    ? `${one(now / scale.now)} в день · было ${one(before / scale.before)}` : currency ? sum(before) : clientsText(before);
  const change = scale && now !== null && before !== null ? comparisonChange(now / scale.now, before / scale.before) : comparisonChange(now, before);
  return <span className="an-delta" data-good={change?.percent ? String(change.percent > 0) : undefined}>
    <small>{!(scale && !currency) && "Было "}{baseline}<span className="visually-hidden"> {cmpText}</span></small>
    {change && !(currency && before<=0) && <span className="an-diff">{change.multiple ? "рост " : ""}{change.text}{scale && currency && " в день"}</span>}
  </span>;
}

/** Первый экран: три-четыре главных ответа, остальное — во вкладках. */
function Answers({ data, cash, now, before, cmpText, scale }: { data: Analytics; cash: number; now: Totals; before: Totals | null; cmpText: string | null; scale: Scale }) {
  const full = data.months.filter(row => !row.partial && row.visits > 0);
  const best = full.length >= 3 ? [...full].sort((a, b) => b.revenue - a.revenue)[0] : null;
  const maxMonth = Math.max(1, ...data.months.map(row => row.revenue));
  const h = data.hypothesis;
  const verdict = { few: "Данных мало", yes: "Да, чаще", no: "Разницы нет", opposite: "Нет, реже" }[h.verdict];
  return <dl className="an-answers" aria-label="Главное за период">
    <div className="an-answer"><dt><span className="an-clients-full">Клиентов за период</span><span className="an-clients-short">Клиенты</span></dt><dd>
      <span className="an-big num">{now.clients.toLocaleString("ru-RU")}</span>
      <p>{visitsText(now.visits)}</p><DeltaLine now={scale ? now.clientDays : now.clients} before={before ? (scale ? before.clientDays : before.clients) : null} cmpText={cmpText} scale={scale} empty={before?.visits === 0} />
    </dd></div>
    <div className="an-answer"><dt>Выручка</dt><dd>
      <span className="an-big num"><FitMoney value={now.revenue} /></span>
      <p>Средний чек <span className="nowrap">{now.check !== null ? sum(now.check) : "—"}</span></p><DeltaLine currency now={now.revenue} before={before?.revenue ?? null} cmpText={cmpText} scale={scale} empty={before?.visits === 0 && before.revenue===0} />
    </dd></div>
    {h.verdict !== "no" && h.verdict !== "few" && <div className="an-answer" data-text=""><dt>В первой половине месяца чаще?</dt><dd>
      <span className="an-big">{verdict}</span>
      <p>{pct(h.firstVisits, h.visits)} % визитов при {pct(h.firstDays, h.days)} % дней</p>
    </dd></div>}
    {!best ? <div className="an-answer" data-text=""><dt>Касса</dt><dd>
      <span className="an-big num" data-result={cash < 0 ? "loss" : undefined}><FitMoney value={cash} /></span>
      <p>Оплаты минус возвраты</p>
    </dd></div> : <div className="an-answer an-best" data-text=""><dt>Лучший полный месяц</dt><dd>
      {/* Главное число — сумма; месяц и клиенты подписью (B-034). */}
      <span className="an-big num">{best ? <FitMoney value={best.revenue} /> : "—"}</span>
      <p>{best.full.replace(/^./, c => c.toUpperCase())} · {clientsText(best.clients)}</p>
      {best && <div className="an-best-bars" aria-hidden="true">
        {data.months.map(row => <span key={row.month} data-partial={row.partial ? "" : undefined} data-best={row.month === best.month ? "" : undefined}
          style={{ height: (Math.max(0, row.revenue / maxMonth) * 32) + "px" }} title={row.full} />)}
      </div>}
    </dd></div>}
  </dl>;
}

function DailyBlock({data}: {data: Analytics}) {
  const rows = data.daily;
  const label = (date: string) => date.slice(8).replace(/^0/, "");
  const table = <table className="tbl">
    <thead><tr><th>Дата</th><th className="num">Клиентов</th><th className="num">Визитов</th>
      <th className="num">Выручка</th><th className="num">Касса</th></tr></thead>
    <tbody>{rows.map(row => <tr key={row.date} data-date={row.date}>
      <td>{dateText(row.date)}</td><td className="num">{row.clients}</td><td className="num">{row.visits}</td>
      <td className="num">{sum(row.revenue)}</td><td className="num">{sum(row.cash)}</td>
    </tr>)}</tbody>
  </table>;
  const active = rows.filter(row => row.visits > 0);
  const chart = <div className="an-pair">
    <Columns caption="Визиты" unit="count" height={180}
      columns={rows.map(row => ({label:label(row.date),full:dateText(row.date),values:[row.visits]}))}
      keys={[{label:"Визитов",color:"var(--s1)"}]} />
    <Columns caption="Выручка" unit="sum" height={180}
      columns={rows.map(row => ({label:label(row.date),full:dateText(row.date),values:[row.revenue]}))}
      keys={[{label:"Выручка",color:"var(--income)"}]} />
  </div>;
  return <Section title={rows.length === 1 ? dateText(rows[0].date) : "Динамика по дням"} icon="bars" className="an-block"
    description="Визиты по дате приёма, выручка по дате начисления или исправления.">
    {rows.length === 1 ? <div className="an-table-wrap">{table}</div> : <ChartSwitch label="дни" chart={chart} table={table} />}
    {rows.length > 1 && <p className="small muted">Дней с визитами — {active.length} из {rows.length}. {active.length > 1 && <>В среднем за такой день — {one(data.visits / active.length)}.</>}</p>}
  </Section>;
}

function MonthsBlock({ data }: { data: Analytics }) {
  const rows = data.months;
  const full = rows.filter(row => !row.partial && row.visits > 0);
  const sorted = [...full].sort((a, b) => b.revenue - a.revenue);
  const best = sorted[0], worst = sorted[sorted.length - 1];
  return <Section title="Динамика по месяцам" icon="bars" description={rows.some(row => row.partial)
    ? <span className="month-key">Светлые столбцы показывают данные за часть месяца.</span> : "Каждый клиент учитывается один раз в месяц."} className="an-block">
    {/* Две величины с разными единицами — два графика друг под другом, а не две шкалы на одном (находка T1-22, правило книги). */}
    <ChartSwitch label="месяцы" chart={<MonthlyCharts key={rows.map(r=>r.month).join()} rows={rows.map(({month,label,full,clients,revenue,partial})=>({month,label,full,clients,revenue,partial}))} />}
      table={<table className="tbl"><thead><tr><th>Месяц</th><th className="num">Клиентов</th><th className="num">Новых</th><th className="num">Визитов</th>
        <th className="num">Выручка</th><th className="num">Касса</th><th className="num">Средний чек</th><th className="num">На клиента</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.month} data-month={row.month.slice(0, 7)}><td>{row.full}{row.partial ? " · неполный" : ""}</td>
          <td className="num">{row.clients}</td><td className="num">{row.fresh}</td><td className="num">{row.visits}</td>
          <td className="num">{sum(row.revenue)}</td><td className="num">{sum(row.cash)}</td>
          <td className="num">{row.check !== null ? sum(row.check) : "—"}</td><td className="num">{row.perClient !== null ? sum(row.perClient) : "—"}</td></tr>)}</tbody>
      </table>} />
    {full.length >= 3 && data.visits >= MIN_VISITS
      ? <Finding base={`Полных месяцев с визитами — ${full.length}.`}>
        {best.revenue === worst.revenue
          ? <>Выручка за каждый полный месяц составила {mln(best.revenue)}.</>
          : <>Самая высокая выручка за полный месяц — {mln(best.revenue)} ({best.full}, {clientsText(best.clients)}). Самая низкая — {mln(worst.revenue)} ({worst.full}, {clientsText(worst.clients)}).</>}
      </Finding>
      : full.length < 3 ? <Few have={full.length} need={3} what="полных месяца" />
      : <Few have={data.visits} need={MIN_VISITS} />}
  </Section>;
}

function PricesBlock({ data }: { data: Analytics }) {
  const rows = data.months;
  const keys = [{ label: "Дешёвые", color: "var(--s3)" }, { label: "Средние", color: "var(--s2)" }, { label: "Дорогие", color: "var(--s1)" }];
  const total = data.tiers.reduce((all, tier) => all + tier.visits, 0);
  return <Section title="Услуги по цене" icon="tag" className="an-block"
    description={<>{data.bounds ? `Нижняя группа до ${sum(data.bounds.low)}, верхняя — свыше ${sum(data.bounds.high)}.` : "Цены визитов по месяцам."} В группы входят только визиты с положительной ценой.
      {rows.some(row => row.partial) && <span className="month-key"> Светлые столбцы — часть месяца.</span>}</>}>
    <ChartSwitch immediate label="цены" chart={<div className="an-pair">
      <Columns caption="Доли визитов по цене" explainPartial={false} unit="count" mode="percent" height={170}
        columns={rows.map(row => ({ label: row.label, full: row.full, values: row.tiers, missing: !row.tiers.some(n=>n>0), partial: row.partial }))} keys={keys} />
      <Columns caption="Средний чек по месяцам" explainPartial={false} unit="sum" height={170}
        columns={rows.map(row => ({ label: row.label, full: row.full, values: [row.check ?? 0], missing: row.check === null, partial: row.partial }))}
        keys={[{ label: "Средний чек", color: "var(--ink-3)" }]} />
    </div>}
      table={<table className="tbl"><thead><tr><th>Месяц</th><th className="num">Визитов</th><th className="num">Средний чек</th>
        <th className="num">Дешёвые</th><th className="num">Средние</th><th className="num">Дорогие</th></tr></thead>
        <tbody>{rows.map(row => { const n = row.tiers[0] + row.tiers[1] + row.tiers[2]; return <tr key={row.month} data-month={row.month.slice(0, 7)}>
          <td>{row.full}{row.partial ? " · неполный" : ""}</td><td className="num">{row.visits}</td><td className="num">{row.check !== null ? sum(row.check) : "—"}</td>
          {row.tiers.map((count, index) => <td key={index} className="num">{n ? `${count} · ${shareLabels(row.tiers)[index]} %` : "—"}</td>)}</tr>; })}</tbody>
        <tfoot><tr><td>Всего</td><td className="num">{data.visits}</td><td /><td colSpan={3}>С ценой выше нуля · {total}. {data.tiers.map(tier => `${tier.label}: ${tier.visits}`).join(" · ")}</td></tr></tfoot>
      </table>} />
    {data.pricedMonths >= 3 && data.dearest && data.cheapest
      ? <Finding base={`Средний чек — сумма начислений визита. Месяцы с ${MIN_MONTH_VISITS}+ визитами: ${data.pricedMonths}.`}>
        Дороже всего берут в {data.dearest.inFull} — средний чек {sum(data.dearest.check ?? 0)}, дешевле — в {data.cheapest.inFull}: {sum(data.cheapest.check ?? 0)}.
        {data.dearest.services.length > 0 && <> В {data.dearest.inFull} больше всего дали {data.dearest.services.map(item => `«${item.name}» (${mln(item.value)})`).join(" и ")}.</>}
      </Finding>
      : <Few have={data.pricedMonths} need={3} what={`месяца с ${MIN_MONTH_VISITS}+ визитами`} />}
  </Section>;
}

function MonthPartBlock({ data }: { data: Analytics }) {
  const h = data.hypothesis;
  const rateFirst = one(h.ratePerDayFirst), rateSecond = one(h.ratePerDaySecond);
  const verdict = {
    few: { tone: "outline" as const, title: "Данных мало", text: h.visits<MIN_HYPOTHESIS ? `Для проверки нужно хотя бы ${MIN_HYPOTHESIS} визитов, сейчас ${h.visits}. Выберите период длиннее.` : "Нужны рабочие дни и визиты в обеих половинах месяца. Выберите более длинный период." },
    yes: { tone: "good" as const, title: "Подтверждается", text: `В первой половине месяца приходят чаще: ${rateFirst} визита в день против ${rateSecond} во второй. Разница больше, чем бывает случайно.` },
    no: { tone: "neutral" as const, title: "Не подтверждается", text: `${rateFirst} визита в день в первой половине и ${rateSecond} во второй. Такая разница бывает и случайно — считать её закономерностью рано.` },
    opposite: { tone: "warn" as const, title: "Наоборот", text: `Во второй половине месяца приходят чаще: ${rateSecond} визита в день против ${rateFirst} в первой. Разница больше, чем бывает случайно.` },
  }[h.verdict];
  const days = data.dayRows.filter(row => row.months > 0);
  const decades = data.decades.filter(row => row.days > 0).map(row => ({ ...row, rate: row.visits / row.days }));
  const ranked = [...decades].sort((a, b) => b.rate - a.rate);
  return <Section title="Часть месяца" icon="clock" description="В какие числа приходят больше и в какие меньше" className="an-block">
    <div className="an-verdict" data-verdict={h.verdict}>
      <div className="an-verdict-head"><b>В первой половине месяца (1–15) приходят чаще?</b><Tag tone={verdict.tone}>{verdict.title}</Tag></div>
      <div className="an-verdict-bars">
        {([["Визиты", h.firstVisits, h.visits], ["Выручка", h.firstRevenue, h.revenue], ["Дни", h.firstDays, h.days]] as const).map(([label, part, whole]) =>
          <div className="an-verdict-row" key={label}><span>{label}</span>
            <span className="an-track" aria-hidden="true"><i style={{ width: `${whole>0 ? Math.min(100,Math.max(0,pct(part,whole))) : 0}%`, background: label === "Дни" ? "var(--ink-4)" : undefined }} /><em style={{ left: "50%" }} /></span>
            <b>{whole>0 ? `${pct(part, whole)} %` : "—"}</b></div>)}
      </div>
      <p>{verdict.text}</p>
      <p><small>В первой половине — {pct(h.firstVisits, h.visits)} % визитов ({h.firstVisits} из {h.visits}) {h.revenue>0 && <>и {pct(h.firstRevenue,h.revenue)} % выручки </>}при {h.days ? pct(h.firstDays,h.days)+" %" : "—"} дней по графику. Дни с визитами учтены всегда. Без графика учитываются календарные дни за вычетом отмеченных выходных.</small></p>
    </div>
    <div className="an-sub">
      <h3>По числам месяца</h3>
      <ChartSwitch label="числа месяца" chart={<Columns caption="Визитов в среднем на каждое число месяца" unit="count"
        columns={data.dayRows.map(row => ({ label: String(row.day), full: `${row.day} число · ${row.months} мес.`, values: [row.months ? Math.round((row.visits / row.months) * 10) / 10 : 0] }))}
        keys={[{ label: "Визитов в среднем", color: "var(--s1)" }]} height={200} />}
        table={<table className="tbl"><thead><tr><th>Часть месяца</th><th className="num">Визитов</th><th className="num">Дней</th><th className="num">В день</th><th className="num">Выручка</th></tr></thead>
          <tbody>{[...data.decades, ...data.halves].map(row => <tr key={row.label} data-part={row.label}><td>{row.label}</td><td className="num">{row.visits}</td>
            <td className="num">{row.days}</td><td className="num">{row.days ? one(row.visits / row.days) : "—"}</td><td className="num">{sum(row.revenue)}</td></tr>)}</tbody>
        </table>} />
      {data.visits >= MIN_VISITS && ranked.length > 1
        ? <Finding base={`${visitsText(data.visits)}; среднее учитывает, сколько раз число встретилось в периоде (31-е бывает не каждый месяц).`}>
          Чаще всего приходят {ranked[0].label} числа — {one(ranked[0].rate)} визита в день, реже — {ranked[ranked.length - 1].label}: {one(ranked[ranked.length - 1].rate)}.
        </Finding>
        : <Few have={data.visits} need={MIN_VISITS} />}
    </div>
    <div className="an-sub">
      <h3>Календарь: месяц × число</h3>
      <Heat caption="Визиты по месяцам и числам" rowHead="Месяц" unit="count" rows={data.calendar}
        cols={Array.from({ length: 31 }, (_, index) => String(index + 1))} />
      {days.length === 0 && <Few have={0} need={MIN_VISITS} />}
    </div>
  </Section>;
}

function WeekBlock({ data, upcoming }: { data: Analytics; upcoming: WeekAvailability | null }) {
  const week = data.week.map(row => ({ ...row, rate: row.days ? row.visits / row.days : 0 }));
  const ranked = [...week].filter(row => row.days > 0).sort((a, b) => b.rate - a.rate);
  const hours = Array.from({ length: data.hourTo - data.hourFrom + 1 }, (_, index) => `${data.hourFrom + index}:00`);
  const empty = ranked.filter(row => row.visits === 0);
  const top = ranked.filter(row => row.rate === ranked[0]?.rate);
  const bottom = ranked.filter(row => row.rate === ranked.at(-1)?.rate);
  return <Section title="Дни недели и часы" icon="heat" description="Закрытые визиты по времени начала записи" className="an-block">
    {upcoming && <Availability week={upcoming} samples={data.durationSamples} />}
    <h3>Визиты за выбранный период</h3>
    {data.visits > data.timedVisits && <p className="an-q">На карте показано {data.timedVisits} из {visitsText(data.visits)}. Визиты без времени входят только в итоги дня.</p>}
    <ChartSwitch label="дни недели" chart={<Heat caption="Визиты по дням недели и часам" rowHead="День" unit="count"
      rows={week.map(row => ({ label: row.label, full: row.name.replace(/^./, c => c.toUpperCase()), values: row.days ? row.hours : row.hours.map(() => null) }))} cols={hours} />}
      table={<table className="tbl"><thead><tr><th>День</th><th className="num">Визитов</th><th className="num">Таких дней</th><th className="num">В среднем</th></tr></thead>
        <tbody>{week.map(row => <tr key={row.label}><td>{row.name}</td><td className="num">{row.visits}</td><td className="num">{row.days}</td><td className="num">{row.days ? one(row.rate) : "—"}</td></tr>)}</tbody>
      </table>} />
    {data.visits >= MIN_VISITS && ranked.length > 1
      ? <Finding base={`${visitsText(data.visits)}. Среднее рассчитано на один такой день периода. Час — время записи.`}>
        {top.length === ranked.length ? <>Среднее число визитов одинаково во все дни.</> :
          <>Больше всего визитов в среднем — {top.map(row => row.name).join(", ")} ({one(top[0].rate)}).
            {empty.length ? <> Без визитов — {empty.map(row => row.name).join(", ")}.</>
              : <> Меньше всего — {bottom.map(row => row.name).join(", ")} ({one(bottom[0].rate)}).</>}</>}
      </Finding>
      : ranked.length < 2 ? <Finding few>Для сравнения выберите хотя бы два дня недели.</Finding>
      : <Few have={data.visits} need={MIN_VISITS} />}
  </Section>;
}

function ClientsBlock({ data, today, retention }: { data: Analytics; today: string; retention: boolean }) {
  const rows = data.months;
  const top = data.topShare;
  const cohort = data.acquisition;
  return <Section title="Клиенты" icon="clients" description="Кто приходит впервые, кто возвращается и откуда" className="an-block">
    <div className={decisions.cohort} data-testid="first-return">
      <div><h3>Возврат после первого визита</h3>
        <p>Новых клиентов за период — {cohort.first}. Считаем второй визит в другой день в течение {RETURN_DAYS} дней после первого, даже за пределами периода.</p>
        {cohort.pending > 0 && <p>Ждём окончания {RETURN_DAYS} дней ещё у {cohort.pending}.</p>}
      </div>
      <div><strong>{cohort.eligible===0 ? "—" : cohort.eligible>=MIN_VISITS ? `${pct(cohort.returned,cohort.eligible)} %` : `${cohort.returned} из ${cohort.eligible}`}</strong>
        <p>{cohort.eligible===0 ? "Пока нет полных наблюдений" : cohort.eligible>=MIN_VISITS
          ? `Вернулись ${cohort.returned} из ${cohort.eligible}` : "вернулись за 60 дней"}</p>
      </div>
    </div>
    <ChartSwitch label="новые и повторные" chart={<Columns caption="Новые и вернувшиеся клиенты по месяцам" unit="count"
      columns={rows.map(row => ({ label: row.label, full: row.full, values: [row.fresh, row.returning], partial: row.partial }))}
      keys={[{ label: "Новые", color: "var(--s3)" }, { label: "Вернувшиеся", color: "var(--s1)" }]} />}
      table={<table className="tbl"><thead><tr><th>Месяц</th><th className="num">Новые</th><th className="num">Вернувшиеся</th><th className="num">Всего</th></tr></thead>
        <tbody>{rows.map(row => <tr key={row.month}><td>{row.full}</td><td className="num">{row.fresh}</td><td className="num">{row.returning}</td><td className="num">{row.clients}</td></tr>)}</tbody>
      </table>} />
    <dl className="an-stats">
      <div><dt>Визиты с повтором за {RETURN_DAYS} дней</dt><dd>{data.returns.base >= MIN_VISITS ? `${pct(data.returns.returned, data.returns.base)} %` : "мало данных"}
        <small>{data.returns.returned} из {visitsText(data.returns.base)} с повтором</small></dd></div>
      <div><dt>Обычный перерыв между визитами</dt><dd>{data.interval !== null && data.gaps >= 10 ? plural(data.interval, "день", "дня", "дней") : "мало данных"}
        <small>посчитано по {plural(data.gaps, "перерыву", "перерывам", "перерывам")}</small></dd></div>
      <div><dt>Доля выручки от 20 % крупнейших клиентов</dt><dd>{top.clients >= 10 && top.revenue > 0 ? `${pct(top.topRevenue, top.revenue)} % выручки` : "мало данных"}
        <small>{top.clients >= 10 && top.revenue > 0 ? `${clientsText(top.top)} из ${top.clients} приносят эту долю` : "Нужно 10 клиентов и положительная выручка"}</small></dd></div>
    </dl>
    <div className="an-pair">
      <div className="an-sub">
        <h3>Откуда приходят</h3>
        <p className="an-q">Источник из карточки клиента: сколько новых пришло за период и сколько принесли все клиенты этого источника</p>
        <ValueBars caption="Выручка по источникам" rows={data.sources.map(row => ({ label: row.label, value: row.revenue, text: mln(row.revenue),
          note: `${plural(row.fresh, "новый", "новых", "новых")} · ${clientsText(row.clients)} всего` }))} />
      </div>
      <div className="an-sub">
        <h3>Кого пора вернуть</h3>
        {retention && data.lapsed.length > 0 && <ActionLink href="/cabinet/retention?reason=long" variant="ghost" icon="send">Открыть очередь напоминаний</ActionLink>}
        <p className="an-q">На {dateText(today)} нет записи и визита {LAPSED_DAYS}+ дней. Сумма за всё время.</p>
        {data.lapsed.length ? <ul className="an-list">{data.lapsed.slice(0, 5).map(item => <li key={item.id}>
          <span><Link prefetch={false} href={`/cabinet/clients/${item.id}`}>{item.name}</Link><small>последний визит {dateText(item.last)} · {visitsText(item.visits)}</small></span>
          <b>{mln(item.total)}</b></li>)}</ul>
          : <p className="an-q">Среди активных карточек таких клиентов нет.</p>}
        {data.lapsed.length > 5 && <p className="an-q">И ещё {clientsText(data.lapsed.length - 5)}.</p>}
      </div>
    </div>
    {data.returns.base >= MIN_VISITS && top.clients >= 10 && top.revenue > 0
      ? <Finding base={`${clientsText(data.clientsSeen)} с визитами за период; считается по ${dateText(today)}.`}>
        {pct(data.returns.returned, data.returns.base)} % визитов заканчиваются повтором в течение {RETURN_DAYS} дней; первые 20 % клиентов дают {pct(top.topRevenue, top.revenue)} % выручки.
        {data.sources[0] && <> Больше всего принёс источник «{data.sources[0].label}» — {mln(data.sources[0].revenue)}.</>}
      </Finding>
      : data.returns.base < MIN_VISITS && <Few have={data.returns.base} need={MIN_VISITS} what={`визитов старше ${RETURN_DAYS} дней`} />}
  </Section>;
}

function ServicesBlock({ data }: { data: Analytics }) {
  const total = data.services.reduce((all, row) => all + row.revenue, 0);
  const top = data.services[0];
  const leaders = data.services.filter(row => row.count >= 5).sort((a,b)=>b.after-a.after);
  const losses = data.services.filter(row=>row.after<0);
  const adjustment = data.totals.revenue-total;
  return <Section title="Услуги" icon="sparkle" description="Остаток — начисления за визиты за вычетом препаратов, до общих расходов кабинета." className="an-block">
    {adjustment!==0 && <p className="an-q">По визитам периода начислено {sum(total)}. Разница с выручкой по дате операции — {sum(adjustment)}. Она включает исправления визитов других периодов.</p>}
    {losses.length>0 && <p className={decisions.loss}>Услуг с отрицательным остатком — {losses.length}. Проверьте цены и списания препаратов.</p>}
    <ServiceRanking rows={data.services} />
    {data.visits >= MIN_VISITS && top && total>0 && top.revenue>0 && (data.services.length===1 || top.revenue>data.services[1].revenue) &&
      <Finding base="Сравнение остатков для услуг с пятью визитами и более. Без списаний стоимость препаратов считается нулевой.">
        Больше всего начислено за «{top.name}» — {sum(top.revenue)} ({pct(top.revenue,total)} %).
        {leaders.length>=2 && leaders[0].after>0 && leaders[0].after>leaders[1].after &&
          <> Самый большой остаток после препаратов у услуги «{leaders[0].name}» — {sum(leaders[0].after)}.</>}
      </Finding>}
    <div className="an-sub">
      <h3>Сезонность услуг</h3>
      <p className="an-q">Визиты по месяцам для лидеров по начислениям, до шести услуг</p>
      <Heat caption="Визиты по услугам и месяцам" rowHead="Услуга" unit="count" rows={data.seasons} cols={data.months.map(row => row.label)} />
    </div>
  </Section>;
}

export default loadReportPage("report", AnalyticsPage);
