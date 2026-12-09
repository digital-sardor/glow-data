import { comparisonChange } from "../../../lib/comparison-change";
import { loadReportPage, type ReportBody } from "../../../lib/report-page";
import styles from "./report.module.css";
import { Tabs } from "../../../components/ui/tabs";
import { can, type FeatureKey } from "../../../lib/features";
import { currentCabinetPolicy } from "../../../lib/admin-cabinet";
import { loadSlot, hasVisibleSlot } from "../../../features/tier/outlet";
import Link from "next/link";
import { ProfileButton } from "../../../components/ui/profile-menu";
import { notFound } from "next/navigation";
import type { TransactionSql } from "postgres";
import { ActionLink, Avatar, Banner, FitMoney, Button, Disclosure, Empty, Field, Icon, Input, Notice, PageHeader, Row, Section, Select, Tag } from "../../../components/ui";
import { commonUnit, compactMoney, inUnit } from "../../../lib/money-format";
import { CompareBars, Donut, LineChart, Sparkline, StackedBars } from "../../../components/ui/charts";
import { totalsFor, type Totals } from "../../../lib/balances";
import { stockLosses } from "../../../features/profit/data";
import { ClientFilter, PeriodPicker, RememberPeriod, RestorePeriod } from "./period-picker";
import { Suspense } from "react";
import { Skeleton } from "../../../components/ui/skeleton";
import { SeenFinances } from "./seen";
import { cleanPeriodQuery, PREF, readPrefs } from "../../../lib/prefs";
import { buckets, bucketLabel, compareCaption, compareRange, daysText, length, periodHref, rangeText, readPeriod, shiftPeriod, stepAllowed, stepList, type PeriodState, type Range } from "../../../lib/periods";
import { businessClock, cabinet, dateText, identifier, money, paymentMethods } from "../../../lib/practice";
import { weekdayText } from "../../../components/ui/day-groups";

const monthNames = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const monthShort = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
// Порядок рядов: соседи далеко по оттенку и различимы при нарушениях цветового зрения (B-087).
const seriesColor = ["var(--s1)", "var(--s3)", "var(--s5)", "var(--s2)", "var(--s4)", "var(--s6)"];
const methodKeys = [
  { key: "card", label: "Карта", color: "var(--s1)" },
  { key: "cash", label: "Наличные", color: "var(--s3)" },
  { key: "transfer", label: "Перевод", color: "var(--s5)" },
];

const monthStart = (day: string, offset = 0) => {
  const date = new Date(day.slice(0, 7) + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 10);
};
const short = (day: string) => dateText(day);

async function monthly(sql: TransactionSql, client: string | null, to: string, cut: string) {
  // Последний месяц считаем по концу выбранного периода, чтобы столбик совпадал с «Кассой».
  const first = monthStart(to, -11);
  const months = Array.from({ length: 12 }, (_, index) => monthStart(first, index));
  const payments = await sql<{ month: string; method: string; kind: string; amount: string }[]>`
    select to_char(recorded_on, 'YYYY-MM') as month, method,
      -- Обратная запись платежа — исправление, а не возврат: вычитается из той же стороны (как в glow.finance_totals).
      case when reversal_of is null then kind when kind = 'refund' then 'receipt' else 'refund' end as kind,
      sum(case when reversal_of is null then amount_sum else -amount_sum end)::text as amount
    from glow.payments where recorded_on between ${first} and ${cut} and (${client}::uuid is null or client_id = ${client})
    group by 1, 2, 3`;
  const totals = await sql<Pick<Totals, "cash" | "revenue" | "after_costs" | "advance" | "debt">[]>`
    select cash,revenue,after_costs,advance,debt from glow.finance_month_series(${first},${cut},${client}) order by month`;
  return months.map((month, index) => {
    const parts: Record<string, number> = {};
    let refunds = 0;
    for (const row of payments.filter(item => item.month === month.slice(0, 7))) {
      if (row.kind === "refund") refunds += Number(row.amount);
      else {
        const key = row.method === "unspecified" ? "cash" : row.method;
        parts[key] = (parts[key] ?? 0) + Number(row.amount);
      }
    }
    const label = monthShort[Number(month.slice(5, 7)) - 1];
    return { month, label, full: `${monthNames[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`, parts, refunds, totals: totals[index] };
  });
}

/** Должники или авансы: первые строки сразу, остальные по раскрытию, внизу итог. */
function MoneyList({ items, kind }: { items: { id: string; name: string; balance: string }[]; kind: "debt" | "advance" }) {
  const shown = 6;
  const amount = (item: { balance: string }) => kind === "debt" ? -BigInt(item.balance) : BigInt(item.balance);
  const total = items.reduce((all, item) => all + (kind === "debt" ? -BigInt(item.balance) : BigInt(item.balance)), BigInt(0));
  const row = (item: { id: string; name: string; balance: string }) => <li key={item.id}>
    <Link prefetch={false} className="lrow" href={`/cabinet/clients/${item.id}#finances`} aria-label={`${item.name}, ${kind === "debt" ? "долг" : "аванс"} ${money(amount(item))}`}>
      <Avatar name={item.name} size="sm" />
      <span className="lrow-main"><span className="lrow-title">{item.name}</span></span>
      <span className="lrow-end"><b className={kind === "debt" ? "money-neg num" : "num"} style={kind === "advance" ? { color: "var(--accent-ink)" } : undefined}>{money(amount(item))}</b><Icon name="chevron-right" className="lrow-chev" /></span>
    </Link>
  </li>;
  return <>
    <ul className="list">{items.slice(0, shown).map(row)}</ul>
    {items.length > shown && <div style={{ padding: "0 18px" }}><Disclosure summary={`Ещё ${items.length - shown}`} quiet>
      <ul className="list">{items.slice(shown).map(row)}</ul>
    </Disclosure></div>}
    <p className="list-total"><span>Итого · {items.length}</span><b className={kind === "debt" ? "money-neg num" : "num"}>{money(total)}</b></p>
  </>;
}

/* Единица для соседних плиток — одна на всю строку (находка U: «млн» рядом с «тыс» сбивает глаз); цифры после запятой — по D-037. */

/** Суммы по дням для отрезка: выручка (начисления) и касса (поступления − возвраты). Только чтение, кабинет — через общее место. */
async function dailyFor(sql: TransactionSql, client: string | null, range: Range) {
  const rows = await sql<{ day: string; revenue: string; cash: string }[]>`
    with r as (select recorded_on, amount_sum as revenue, 0::bigint as cash from glow.charges
        where recorded_on between ${range.from} and ${range.to} and (${client}::uuid is null or client_id = ${client})
      union all select recorded_on, 0, case kind when 'receipt' then amount_sum else -amount_sum end from glow.payments
        where recorded_on between ${range.from} and ${range.to} and (${client}::uuid is null or client_id = ${client}))
    select recorded_on::text as day, sum(revenue)::text as revenue, sum(cash)::text as cash from r group by 1`;
  return new Map(rows.map(row => [row.day, { revenue: Number(row.revenue), cash: Number(row.cash) }]));
}

async function FinancesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }, body: ReportBody) {
  const requested = await searchParams;
  // Сначала короткая проверка (клиент из адреса — свой?), и только потом поток с каркасом: чужой клиент отвечает 404, а не 200.
  const prefs = await cabinet(async sql => await readPrefs(sql));
  const saved = prefs.get(PREF.financesPeriod), seen = prefs.get(PREF.financesSeen) === "1";
  // Запоминание (D-043): голый адрес из меню открывает последний выбор периода в этом кабинете, на любом устройстве (без клиента).
  const restored = Object.keys(requested).length === 0 && saved ? cleanPeriodQuery(saved) : "";
  const params = restored ? Object.fromEntries(new URLSearchParams(restored)) : requested;
  const head = await cabinet(async sql => {
    const { day } = await businessClock(sql);
    const [{ first, blank }] = await sql<{ first: string; blank: boolean }[]>`select coalesce(least(
      (select min(recorded_on) from glow.payments), (select min(recorded_on) from glow.charges),
      (select min(recorded_on) from glow.stock2_movements where kind='loss')), glow.business_date())::text as first,
      not exists(select 1 from glow.payments) and not exists(select 1 from glow.charges)
      and not exists(select 1 from glow.stock2_movements where kind='loss') as blank`;
    const clients = await sql<{ id: string; name: string }[]>`select id, name from glow.clients order by name, id`;
    const read = readPeriod(params, day, first, "this-month", await can("flexibleComparison", sql));
    const client = read.state?.client ?? (typeof params.client === "string" ? params.client : null) ?? null;
    if (client !== null && (!identifier(client) || !clients.some(item => item.id === client))) notFound();
    return { day, first, blank, clients, client, saved, seen, error: read.state ? null : read.error, state: read.state };
  });

  const today = head.day;
  const clientName = head.client ? head.clients.find(item => item.id === head.client)?.name : null;
  const picker = (state: PeriodState | null, cmp: Range | null) => <div className="period-bar">
    <RestorePeriod restored={restored} path="/cabinet/finances" />
    <PeriodPicker today={today} first={head.first} state={state} compare={cmp} client={head.client}
      prev={state ? (() => { const s = shiftPeriod(state, -1, today); return s ? periodHref(s) : null; })() : null}
      next={state ? (() => { const s = shiftPeriod(state, 1, today); return s ? periodHref(s) : null; })() : null} />
    {state && <p className="period-caption" data-testid="compare-line">{compareCaption(state, cmp, today, true)}</p>}
    {state && <ClientFilter state={state} clients={[...head.clients]} client={head.client} />}
    {state && <RememberPeriod prefKey={PREF.financesPeriod} saved={head.saved} query={periodHref({ ...state, client: null }).split("?")[1] ?? ""} />}
  </div>;

  const actions = <>
    {!head.client && await can("expenses") && <ActionLink href="/cabinet/settings#add-expense" size="sm" icon="plus" aria-label="Внести расход">
      <span><span className={styles.expenseVerb}>Внести </span><span className={styles.expenseNoun}>расход</span></span>
    </ActionLink>}
    <ProfileButton place="head" />
  </>;
  if (!head.state) return <div className={`page ${styles.screen}`}>
    <SeenFinances already={head.seen} />
    <PageHeader title="Финансы" subtitle="Деньги кабинета за выбранный период" actions={actions} />
    {picker(null, null)}
    <Notice error>{head.error ?? "Проверьте даты периода."}</Notice>
  </div>;

  const state = head.state;
  const cmp = compareRange(state);
  const page = typeof params.ops === "string" && /^[1-9]\d{0,5}$/.test(params.ops) ? Number(params.ops) : 0;
  return <div className={`page ${styles.screen}`}>
    <SeenFinances already={head.seen} />
    <PageHeader title="Финансы" subtitle={<>{rangeText(state, today)}{clientName && <> · {clientName}</>}</>} actions={actions} />
    {picker(state, cmp)}
    {/* Без key: при смене периода старые цифры стоят, пока не придут новые, — экран не мигает каркасом (P2, «менять на месте»). */}
    <Suspense fallback={<Skeleton kind="finances" />}>
      {body(() => loadFinanceBody({ page, state, cmp, client: head.client, blank: head.blank, today }))}
    </Suspense>
  </div>;
}

/** Тяжёлая часть отчёта: суммы, ряды, списки. Только чтение, кабинет — через общее место. */
async function loadFinanceBody({ page, state, cmp, client, blank, today }: { page: number; state: PeriodState; cmp: Range | null; client: string | null; blank: boolean; today: string }) {
  const policy = await currentCabinetPolicy();
  // «Скидки» и «Маржа услуг» живут во вкладке «Услуги», остальное — в «Планировании» (K, 24.11).
  const servicesFeature = (key: FeatureKey) => key === "discounts" || key === "marginAlerts";
  const planFeature = (key: FeatureKey) => !servicesFeature(key);
  const planning = !client && hasVisibleSlot("finances", policy, planFeature, false);
  const previewPlanning = !client && !planning && hasVisibleSlot("finances", policy, planFeature);
  const limit = page ? 30 : 6;
  const offset = page ? (page - 1) * limit : 0;
  const operationsHref = (target: number) => {
    const [path, query] = periodHref(state).split("?");
    const params = new URLSearchParams(query);
    if (target) params.set("ops", String(target));
    return path + "?" + params.toString() + "#operations";
  };
  const data = await cabinet(async sql => {
    const [totals, previous, months, nowDays, cmpDays, losses] = await Promise.all([
      sql<(Totals & { balances: { id: string; name: string; balance: string }[] })[]>`
        select * from glow.finance_snapshot(${state.from},${state.to},${client},true)`.then(([row]) => row),
      cmp ? totalsFor(sql, client, cmp.from, cmp.to) : null,
      monthly(sql, client, state.to, state.to),
      dailyFor(sql, client, state),
      cmp ? dailyFor(sql, client, cmp) : null,
      client ? 0 : stockLosses(sql, state.from, state.to),
    ]);
    return { blank, totals, previous, months, nowDays, cmpDays, losses,
      cmpServices: cmp ? await sql<{ name: string; amount: string }[]>`
        select coalesce(s.name, 'Без услуги') as name, sum(c.amount_sum)::text as amount
        from glow.charges c left join glow.services s on s.id = c.service_id
        where c.recorded_on between ${cmp.from} and ${cmp.to} and (${client}::uuid is null or c.client_id = ${client})
        group by 1` : [],
      methods: await sql<{ method: string; amount: string }[]>`
        select case method when 'unspecified' then 'cash' else method end as method,
          sum(case when reversal_of is null then amount_sum else -amount_sum end)::text as amount
        from glow.payments where ((kind = 'receipt' and reversal_of is null) or (kind = 'refund' and reversal_of is not null)) and recorded_on between ${state.from} and ${state.to}
          and (${client}::uuid is null or client_id = ${client})
        group by 1`,
      services: await sql<{ name: string; amount: string }[]>`
        select coalesce(s.name, 'Без услуги') as name, sum(c.amount_sum)::text as amount
        from glow.charges c left join glow.services s on s.id = c.service_id
        where c.recorded_on between ${state.from} and ${state.to} and (${client}::uuid is null or c.client_id = ${client})
        group by 1 having sum(c.amount_sum) > 0 order by sum(c.amount_sum) desc`,
      balances: totals.balances,
      operations: await sql<{ id: string; day: string; name: string; client_id: string; kind: string; reversal: boolean; method: keyof typeof paymentMethods; amount: string }[]>`
        select p.id, p.recorded_on::text as day, c.name, c.id as client_id, p.kind, p.reversal_of is not null as reversal, p.method, p.amount_sum::text as amount
        from glow.payments p join glow.clients c on c.id = p.client_id
        where p.recorded_on between ${state.from} and ${state.to} and (${client}::uuid is null or p.client_id = ${client})
        order by p.recorded_on desc, p.id limit ${limit + 1} offset ${offset}`,
    };
  });

  const operations = data.operations.slice(0, limit);
  const more = data.operations.length > limit;
  const totals = data.totals as Totals;
  const previous = data.previous as Totals | null;
  const months = data.months!;
  const nowLength = length(state);
  const cmpLength = cmp ? length(cmp) : 0;
  const unequal = cmp !== null && cmpLength !== nowLength;
  const empty = data.losses === 0 && [totals.receipts, totals.refunds, totals.revenue, totals.costs].every(value => value === "0");
  const noCompare = previous !== null && (["receipts", "refunds", "revenue", "costs", "advance", "debt"] as const).every(key => previous[key] === "0");
  const kpis: { label: string; id: string; key: keyof Totals; series: number[]; good: "up" | "down" | null; color: string; note: string; flow: boolean }[] = [
    { label: "Касса", id: "cash", key: "cash", series: months.map(item => Number(item.totals.cash)), good: "up", color: "var(--s1)", note: totals.refunds === "0" ? "Возвратов не было" : "Поступления минус возвраты", flow: true },
    { label: "Выручка", id: "revenue", key: "revenue", series: months.map(item => Number(item.totals.revenue)), good: "up", color: "var(--s1)", note: "Услуги оказаны, оплачены или нет", flow: true },
    { label: "Остаток после затрат", id: "after-costs", key: "after_costs", series: months.map(item => Number(item.totals.after_costs)), good: "up", color: "var(--s6)", note: "", flow: true },
    { label: "Авансы на конец периода", id: "period-advance", key: "advance", series: months.map(item => Number(item.totals.advance)), good: null, color: "var(--accent)", note: "Оплачено вперёд за будущие услуги", flow: false },
    { label: "Долги на конец периода", id: "period-debt", key: "debt", series: months.map(item => Number(item.totals.debt)), good: "down", color: "var(--bad)", note: "Клиенты должны за оказанные услуги", flow: false },
  ];
  const tileUnit = commonUnit(kpis.map(kpi => Number(totals[kpi.key])));
  const rowUnit = commonUnit([totals.receipts, totals.refunds].map(Number));
  const debtors = (data.balances ?? []).filter(item => Number(item.balance) < 0);
  const advances = (data.balances ?? []).filter(item => Number(item.balance) > 0).sort((a, b) => Number(b.balance) - Number(a.balance));
  const services = data.services ?? [];
  const top = services.slice(0, 5).map((item, index) => ({ label: item.name, value: Number(item.amount), color: seriesColor[index] }));
  const rest = services.slice(5).reduce((all, item) => all + Number(item.amount), 0);
  if (rest > 0) top.push({ label: "Остальное", value: rest, color: "var(--s-other)" });

  // Ряды графика: корзины по шагу, сравнение выровнено по номеру корзины (день 1 к дню 1).
  const metric = state.metric;
  const fill = (range: Range, days: Map<string, { revenue: number; cash: number }>) => buckets(range, state.step).map(bucket => {
    let total = 0;
    for (const [key, value] of days) if (key >= bucket.from && key <= bucket.to) total += value[metric];
    return { bucket, total };
  });
  const nowSeries = fill(state, data.nowDays!);
  // Последняя неделя или месяц не полные (находка T1-14) — на графике отрезок к ним пунктиром и «идёт».
  const lastBucket = nowSeries.at(-1)?.bucket;
  const monthEnd = (day: string) => new Date(Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)), 0)).toISOString().slice(0, 10);
  const partialLast = !!lastBucket && (state.step === "week" ? length(lastBucket) < 7
    : state.step === "month" ? lastBucket.to !== monthEnd(lastBucket.from) : false);
  const cmpSeries = cmp && data.cmpDays ? fill(cmp, data.cmpDays) : [];
  const count = Math.max(nowSeries.length, cmpSeries.length);
  const running = (list: { total: number }[]) => { let acc = 0; return list.map(item => state.cumulative ? (acc += item.total) : item.total); };
  const nowValues = running(nowSeries), cmpValues = running(cmpSeries);
  const showComparison = cmp !== null && !noCompare && cmpValues.some(value => value !== 0);
  const stepWord = { day: "день", week: "неделя", month: "месяц" }[state.step];
  const axis = Array.from({ length: count }, (_, index) => unequal
    ? `${stepWord} ${index + 1}` : bucketLabel((nowSeries[index] ?? cmpSeries[index]).bucket, state.step));
  const nowText = rangeText(state, today), cmpText = cmp ? rangeText(cmp, today, false, false) : "";
  const metricName = metric === "cash" ? "Касса" : "Выручка";
  const chartHref = (change: Partial<PeriodState>) => periodHref(state, change);
  const partialMonth = state.to !== monthEnd(state.to);
  // Подпись сравнения стоит в строке периода (D-038); здесь — только когда сравнить не с чем.
  const compareEmpty = cmp && noCompare ? `Для сравнения с ${cmpText} нет данных` : null;

  // Пустой кабинет (V-012, A-065, B-074): не пять плиток «0 сум», а одно пустое состояние с выходом.
  if (data.blank) return <Empty icon="finance" title="Цифры появятся после первого приёма"
    action={<ActionLink href="/cabinet" icon="today">Открыть «Сегодня»</ActionLink>}>
    Закройте приём или примите платёж — касса, выручка, авансы и долги посчитаются сами.
  </Empty>;
  return <>
    {empty && (data.blank ? <Banner tone="accent" icon="info">Цифры появятся после первого завершённого приёма или платежа.</Banner>
      : <Banner tone="accent" icon="info">За этот период движений нет. Выберите другой период или весь кабинет.</Banner>)}
    {/* Плитки стоят прямо на странице, без карточки-обёртки, как в книге (глава screen-finance). */}
    <section className="kpi-block" aria-labelledby="period-summary">
      <div className="kpi-block-head">
        <h2 id="period-summary" className="visually-hidden">Сводка за период</h2>
        {/* K, 05:20: «нет данных» дописывается к строке сравнения в ряду периода (v9.css), отдельной второй строкой не стоит. */}
        {compareEmpty && <p className="small muted" data-testid="compare-empty" hidden>{compareEmpty}</p>}
      </div>
      <dl className="kpis enter-list">
        {kpis.map((kpi, index) => {
          const value = Number(totals[kpi.key]), before = previous ? Number(previous[kpi.key]) : 0;
          // Разная длина: потоки сравниваем в среднем за день, итог по сумме — только справкой и без цвета (глава «Период и сравнение»).
          const perDay = unequal && kpi.flow;
          const delta = !previous || noCompare ? null : perDay ? comparisonChange(value / nowLength, before / cmpLength) : comparisonChange(value, before);
          const sumDelta = perDay ? comparisonChange(value, before) : null;
          const good = delta === null || kpi.good === null || delta.percent === 0 ? undefined : (delta.percent > 0) === (kpi.good === "up");
          return <div className={`kpi${index === 0 ? " kpi-key" : ""}`} key={kpi.id}>
            <dt><span className="kpi-dot" style={{ background: kpi.color }} />{kpi.label}</dt>
            <dd>
              {/* Целиком, если помещается («33 700 000 сум»); в узкой плитке — коротко, и тогда точная сумма строкой ниже. */}
              <p className="kpi-value"><FitMoney value={value} unit={tileUnit} rounded /></p>
              <p className="kpi-exact" data-testid={kpi.id} data-fit="">{money(totals[kpi.key])}</p>
              <p className={kpi.id === "after-costs" ? `kpi-note ${styles.costNote}` : "kpi-note"}>{kpi.id === "after-costs" ?
                <>Списания препаратов · <span data-testid="costs">{money(totals.costs)}</span>
                  {data.losses !== 0 && <><br />Из них потери · <span data-testid="stock-losses">{money(data.losses)}</span></>}</> : kpi.note}</p>
              {previous && !noCompare && <p className="kpi-delta" data-good={good === undefined ? undefined : String(good)} data-testid={`${kpi.id}-delta`}>
                {delta === null ? "нет базы" : <><Icon name={delta.percent > 0 ? "arrow-up-right" : delta.percent < 0 ? "arrow-down-right" : "arrow-right"} />
                  {delta.text}{perDay && <span className="kpi-delta-unit"> в день</span>}
                  <span className="visually-hidden"> к {cmpText}</span></>}
              </p>}
              {perDay && sumDelta !== null && <p className="kpi-delta-sum" title="Суммы за отрезки разной длины сравнивать напрямую нельзя">
                в сумме {sumDelta.text} · ≠ длина</p>}
              <Sparkline values={kpi.series} color={kpi.color} label={`${kpi.label} по месяцам`} partial />
            </dd>
          </div>;
        })}
      </dl>
      {/* Итоги строкой в той же единице; точная сумма — для чтения с экрана и на ноутбуке. */}

    </section>

    <Tabs label="Разделы финансов" tabs={[
      { id: "dynamics", label: "Динамика" },
      { id: "clients", label: "Клиенты" },
      { id: "services", label: "Услуги", anchors: ["service-discounts", "margin-alerts"] },
      { id: "operations", label: "Операции", anchors: ["operations"] },
      ...(planning ? [{ id: "planning", label: "Планирование", anchors: ["finance-planning", "profit", "income-goal", "profit-forecast", "cash-check"] }] : []),
    ]}>
      <div className={`${styles.modules} ${styles.dynamics}`}>
        {cmp && state.compare === "year" && !showComparison && <p className="compare-empty chart-empty">Год назад данных нет.</p>}
        <Section title={`${metricName}${state.cumulative ? " нарастающим итогом" : ` по ${{ day: "дням", week: "неделям", month: "месяцам" }[state.step]}`}`} icon="line"
          description={showComparison ? `${nowText} · пунктир — ${cmpText}${unequal ? " · выровнено по " + { day: "дню", week: "неделе", month: "месяцу" }[state.step] + " отрезка" : ""} · млн сум` : `${nowText} · млн сум`}>
          <div className="chart-controls">
            <nav className="seg" aria-label="Шаг графика">
              {stepList.filter(item => stepAllowed(item.key, nowLength)).map(item => <Link key={item.key} prefetch={false} href={chartHref({ step: item.key })} aria-current={state.step === item.key ? "true" : undefined} scroll={false}>{item.label}</Link>)}
            </nav>
            <details className="chart-options">
              <summary aria-label="Вид графика"><Icon name="more" /></summary>
              <div className="chart-options-panel">
            <nav className="seg" aria-label="Что на графике">
              {(["revenue", "cash"] as const).map(key => <Link key={key} prefetch={false} href={chartHref({ metric: key })} aria-current={metric === key ? "true" : undefined} scroll={false}>{key === "cash" ? "Касса" : "Выручка"}</Link>)}
            </nav>
            <Link className={state.cumulative ? "chip is-on" : "chip"} prefetch={false} href={chartHref({ cumulative: !state.cumulative })} aria-pressed={state.cumulative} scroll={false}>
              <Icon name={state.cumulative ? "check" : "line"} />Нарастающим итогом</Link>
              </div>
            </details>
          </div>
          {nowSeries.length >= 3 && !empty ? <LineChart partialLast={partialLast && count === nowSeries.length} caption={`${metricName} за ${nowText}${showComparison ? `, пунктир — ${cmpText}` : ""}`}
            labels={axis}
            series={[
              { label: nowText, color: "var(--s1)", values: Array.from({ length: count }, (_, index) => index < nowValues.length && nowSeries[index].bucket.from <= today ? nowValues[index] : null), area: true,
                points: nowSeries.map(item => rangeText(item.bucket, today, true)) },
              ...(showComparison ? [{ label: cmpText, color: "var(--ink-3)", values: Array.from({ length: count }, (_, index) => index < cmpValues.length ? cmpValues[index] : null), dashed: true,
                points: cmpSeries.map(item => rangeText(item.bucket, today, true)) }] : []),
            ]} /> : <div className="chart-empty"><Icon name="line" />{empty ? "За период движений нет." : "Для графика нужен период от трёх дней. Цифры за период — в плитках выше."}</div>}
        </Section>
        <Section title="Поступления по месяцам" icon="bars" description={`${months[0].full.toLowerCase()} — ${months.at(-1)!.full.toLowerCase()} по ${short(state.to)} · по способу оплаты, млн сум`}>
          {months.some(item => Object.keys(item.parts).length) ? <StackedBars caption="Поступления по месяцам по способам оплаты" keys={methodKeys}
            columns={months.map((item, index) => ({ label: item.label, full: index === months.length - 1 && partialMonth ? `${item.full}, по ${short(state.to)}` : item.full,
              parts: item.parts, negative: item.refunds, partial: index === months.length - 1 && partialMonth }))} /> :
            <div className="chart-empty"><Icon name="bars" />Поступлений за 12 месяцев нет.</div>}
        </Section>
      {totals.refunds !== "0" && <dl className={`kpi-row kpi-row-line ${styles.cashParts}`} aria-label="Состав кассы">
        {([["Поступления", "receipts", "receipts"], ["Возвраты", "refunds", "refunds"]] as const).map(([label, id, key]) => {
          return <div key={id}><dt>{label}</dt><dd>
            <span className="kpi-row-short" aria-hidden="true"><FitMoney value={Number(totals[key])} unit={rowUnit} /></span>
            <span className="kpi-row-exact" data-testid={id}>{money(totals[key])}</span>
          </dd></div>;
        })}
      </dl>}
      {previewPlanning && await loadSlot({ name: "finances", where: planFeature, context: { date: today, from: state.from, to: state.to, clientId: client } })}
      </div>
      <div className={styles.modules}>
        <Section title="Должники" icon="debt" count={debtors.length} description={`На ${dateText(state.to)}`} flush>
          {debtors.length ? <MoneyList items={debtors} kind="debt" /> : <div style={{ padding: "0 18px 18px" }}><Empty icon="success" title="Долгов нет." /></div>}
        </Section>
        <Section title="Авансы клиентов" icon="advance" count={advances.length} description="Деньги, за которые ещё не оказаны услуги" flush>
          {advances.length ? <MoneyList items={advances} kind="advance" /> : <div style={{ padding: "0 18px 18px" }}><Empty icon="advance" title="Авансов нет." /></div>}
        </Section>
      </div>
      <div className={styles.modules}>
        {(() => {
          const methods = methodKeys.map(item => ({ label: item.label, color: item.color, value: Number(data.methods?.find(row => row.method === item.key)?.amount ?? 0) })).filter(item => item.value > 0);
          const paid = methods.reduce((all, item) => all + item.value, 0);
          return <Section title="Способы оплаты" icon="donut" description={`${nowText} · поступления без возвратов`}>
            {methods.length ? <Donut caption="Доли поступлений по способам оплаты" parts={methods} center={compactMoney(paid)} /> :
              <div className="chart-empty"><Icon name="donut" />Поступлений за период нет.</div>}
          </Section>;
        })()}
        <Section title="Выручка по услугам" icon={cmp && !noCompare ? "bars" : "donut"} description={cmp && !noCompare ? `${nowText} к ${cmpText}${unequal ? " · сравнение пересчитано на ту же длину" : ""}` : nowText}>
          {cmp && !noCompare && services.length ? <CompareBars caption="Выручка по услугам: выбранный период и сравнение" nowLabel={nowText} cmpLabel={cmpText}
            rows={(() => {
              // Разная длина отрезков: сравнение пересчитано на ту же длину (глава «Период и сравнение» — честно, «в среднем за день»).
              const was = (name: string) => Number(data.cmpServices?.find(row => row.name === name)?.amount ?? 0) * (unequal ? nowLength / cmpLength : 1);
              const shown = services.length > 6 ? services.slice(0, 5) : services;
              const rest = services.slice(shown.length);
              // Все услуги в сумме: остальные — одной строкой, чтобы сумма строк совпадала с выручкой (находка T1 № 4).
              return [...shown.map(item => ({ label: item.name, now: Number(item.amount), before: Math.round(was(item.name)) || null })),
                ...(rest.length ? [{ label: `Остальные · ${rest.length}`, now: rest.reduce((all, item) => all + Number(item.amount), 0),
                  before: Math.round(rest.reduce((all, item) => all + was(item.name), 0)) || null }] : [])];
            })()} />
          : top.length ? <Donut caption="Доли выручки по услугам" parts={top} center={compactMoney(Number(totals.revenue))} /> :
            <div className="chart-empty"><Icon name="donut" />Услуг за период нет.</div>}
        </Section>
        {await loadSlot({ name: "finances", where: servicesFeature, context: { date: today, from: state.from, to: state.to, clientId: client } })}
      </div>
      <div>
        <Section id="operations" className="order-4" title={page ? "Все операции" : "Последние операции"} icon="table"
          description={page ? `Платежи за период · страница ${page}` : "До шести последних платежей за период"} flush>
          {operations.length ? <div className="tbl-wrap" style={{ margin: 0, padding: "0 18px 12px" }}>
            <table className="tbl tbl-cards">
              <thead><tr><th>Клиент</th><th>Операция</th><th className="r">Сумма</th></tr></thead>
              {/* По дням: заголовок дня отделяет группы, внутри дня строки идут ровным шагом (D-036). */}
              <tbody>{operations.flatMap((item, index, all) => [
                ...(index === 0 || all[index - 1].day !== item.day ? [<tr key={`day-${item.day}`} className="tbl-day"><th colSpan={3} scope="rowgroup">{dateText(item.day)}<small>{weekdayText(item.day)}</small></th></tr>] : []),
                <tr key={item.id}>
                <td><Link prefetch={false} href={`/cabinet/clients/${item.client_id}#finances`}>{item.name}</Link></td>
                <td>{item.reversal ? <Tag tone="outline">Отмена ошибки</Tag> : item.kind === "refund" ? <Tag tone="bad">Возврат</Tag> : <span className="pay-tag" data-method={item.method}><Tag>{paymentMethods[item.method]}</Tag></span>}</td>
                <td className="r"><b className={item.kind === "refund" ? "money-neg" : undefined}>{money(item.kind === "refund" ? -BigInt(item.amount) : item.amount)}</b></td>
              </tr>])}</tbody>
              <tfoot><tr><td colSpan={2}>{operations.length === 1 ? "Сумма этой операции" : `Сумма этих ${operations.length} ${operations.length % 10 === 1 && operations.length % 100 !== 11 ? "операции" : "операций"}`}<small className="tfoot-note"> · итог периода — «Касса» выше</small></td>
                <td className="r"><b>{money(operations.reduce((all, item) => all + (item.kind === "refund" ? -BigInt(item.amount) : BigInt(item.amount)), BigInt(0)))}</b></td></tr></tfoot>
            </table>
          </div> : <div style={{ padding: "0 18px 18px" }}><Empty icon="table" title={page ? "На этой странице платежей нет." : "Платежей за период нет."} /></div>}
          {(page > 0 || more) && <nav className="links-row" aria-label="Страницы операций">
            {page > 0 && <ActionLink size="sm" href={operationsHref(0)}>Последние 6</ActionLink>}
            {page > 1 && <ActionLink size="sm" href={operationsHref(page - 1)}>Назад</ActionLink>}
            {more && <ActionLink size="sm" href={operationsHref(page + 1)}>{page ? "Далее" : "Все операции"}</ActionLink>}
          </nav>}
        </Section>
      </div>
      {planning && <div id="finance-planning" className={styles.modules}>
        {await loadSlot({ name: "finances", where: planFeature, context: { date: today, from: state.from, to: state.to, clientId: client } })}
      </div>}
    </Tabs>
  </>;
}

export default loadReportPage(FinancesPage);
