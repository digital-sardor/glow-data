import Link from "next/link";
import { notFound } from "next/navigation";
import type { TransactionSql } from "postgres";
import { Avatar, Banner, Button, Disclosure, Empty, Field, Icon, Input, Notice, PageHeader, Row, Section, Select, shortMoney, Tag } from "../../../components/ui";
import { Donut, LineChart, Sparkline, StackedBars } from "../../../components/ui/charts";
import { totalsFor, type Totals } from "../../../lib/balances";
import { PeriodFilter } from "./period-filter";
import { businessClock, cabinet, dateText, identifier, money, paymentMethods, validDay } from "../../../lib/practice";

const monthNames = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const monthShort = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const seriesColor = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)"];
const methodKeys = [
  { key: "card", label: "Карта", color: "var(--s1)" },
  { key: "cash", label: "Наличные", color: "var(--s2)" },
  { key: "transfer", label: "Перевод", color: "var(--s3)" },
];

const shift = (day: string, days: number) => {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
};
const monthStart = (day: string, offset = 0) => {
  const date = new Date(day.slice(0, 7) + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 10);
};
const monthEnd = (day: string) => shift(monthStart(day, 1), -1);
const span = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
// Отрезок дат одним тире: «1–23 окт 2026» или «28 сен – 4 окт 2026».
const monthName = (day: string) => ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"][Number(day.slice(5, 7)) - 1];
const range = (from: string, to: string) => from.slice(0, 7) === to.slice(0, 7)
  ? `${Number(from.slice(8))}–${short(to)} ${to.slice(0, 4)}` : `${short(from)} – ${short(to)} ${to.slice(0, 4)}`;
const short = (day: string) => `${Number(day.slice(8))} ${monthShort[Number(day.slice(5, 7)) - 1]}`;

async function monthly(sql: TransactionSql, client: string | null, to: string, cut: string) {
  // Последний месяц считаем по концу выбранного периода, чтобы столбик совпадал с «Кассой».
  const end = (month: string) => (monthEnd(month) < cut ? monthEnd(month) : cut);
  const first = monthStart(to, -11);
  const months = Array.from({ length: 12 }, (_, index) => monthStart(first, index));
  const payments = await sql<{ month: string; method: string; kind: string; amount: string }[]>`
    select to_char(recorded_on, 'YYYY-MM') as month, method, kind, sum(amount_sum)::text as amount
    from glow.payments where recorded_on between ${first} and ${cut} and (${client}::uuid is null or client_id = ${client})
    group by 1, 2, 3`;
  const totals = await Promise.all(months.map(month => totalsFor(sql, client, month, end(month))));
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
    <Link className="lrow" href={`/cabinet/clients/${item.id}#finances`} aria-label={`${item.name}, ${kind === "debt" ? "долг" : "аванс"} ${money(amount(item))}`}>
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

export default async function FinancesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const data = await cabinet(async sql => {
    const { day } = await businessClock(sql);
    const from = params.from ?? day.slice(0, 7) + "-01";
    const to = params.to ?? day;
    const client = params.client || null;
    const clients = await sql<{ id: string; name: string }[]>`select id, name from glow.clients order by name, id`;
    if (client !== null && (typeof client !== "string" || !identifier(client) || !clients.some(item => item.id === client))) notFound();
    const validFrom = typeof from === "string" && validDay(from) ? from : "";
    const validTo = typeof to === "string" && validDay(to) ? to : "";
    const valid = Boolean(validFrom && validTo && validFrom <= validTo && span(validFrom, validTo) <= 1100);
    if (!valid) return { day, from: validFrom, to: validTo, client, clients, totals: null };
    const length = span(validFrom, validTo);
    // Период с первого числа сравниваем с теми же днями прошлых месяцев (1–23 нояб. → 1–23 окт.),
    // иначе — с предыдущим отрезком той же длины.
    const monthsTouched = (Number(validTo.slice(0, 4)) * 12 + Number(validTo.slice(5, 7))) - (Number(validFrom.slice(0, 4)) * 12 + Number(validFrom.slice(5, 7))) + 1;
    let prevFrom = shift(validFrom, -length), prevTo = shift(validFrom, -1);
    if (validFrom.endsWith("-01")) {
      prevFrom = monthStart(validFrom, -monthsTouched);
      const lastMonth = monthStart(validTo, -monthsTouched);
      const sameDay = lastMonth.slice(0, 8) + validTo.slice(8);
      prevTo = validDay(sameDay) && sameDay <= monthEnd(lastMonth) ? sameDay : monthEnd(lastMonth);
    }
    const daily = await sql<{ day: string; revenue: string; previous: string }[]>`
      select d::date::text as day,
        (select coalesce(sum(amount_sum), 0) from glow.charges c where c.recorded_on = d::date and (${client}::uuid is null or c.client_id = ${client}))::text as revenue,
        (select coalesce(sum(amount_sum), 0) from glow.charges c where c.recorded_on = (${prevFrom}::date + (d::date - ${validFrom}::date)) and c.recorded_on <= ${prevTo}::date and (${client}::uuid is null or c.client_id = ${client}))::text as previous
      from generate_series(${validFrom}::date, ${validTo}::date, interval '1 day') d order by d`;
    return {
      day, from: validFrom, to: validTo, client, clients, prevFrom, prevTo,
      totals: await totalsFor(sql, client, validFrom, validTo),
      previous: await totalsFor(sql, client, prevFrom, prevTo),
      months: await monthly(sql, client, validTo, validTo),
      daily,
      services: await sql<{ name: string; amount: string }[]>`
        select coalesce(s.name, 'Без услуги') as name, sum(c.amount_sum)::text as amount
        from glow.charges c left join glow.services s on s.id = c.service_id
        where c.recorded_on between ${validFrom} and ${validTo} and (${client}::uuid is null or c.client_id = ${client})
        group by 1 having sum(c.amount_sum) > 0 order by sum(c.amount_sum) desc`,
      balances: await sql<{ id: string; name: string; balance: string }[]>`
        with e as (
          select client_id, case kind when 'receipt' then amount_sum else -amount_sum end as v from glow.payments where recorded_on <= ${validTo}
          union all select client_id, -amount_sum from glow.charges where recorded_on <= ${validTo}
        )
        select c.id, c.name, sum(e.v)::text as balance from e join glow.clients c on c.id = e.client_id
        where (${client}::uuid is null or c.id = ${client})
        group by c.id, c.name having sum(e.v) <> 0 order by sum(e.v)`,
      operations: await sql<{ id: string; day: string; name: string; client_id: string; kind: string; method: keyof typeof paymentMethods; amount: string }[]>`
        select p.id, p.recorded_on::text as day, c.name, c.id as client_id, p.kind, p.method, p.amount_sum::text as amount
        from glow.payments p join glow.clients c on c.id = p.client_id
        where p.recorded_on between ${validFrom} and ${validTo} and (${client}::uuid is null or p.client_id = ${client})
        order by p.recorded_on desc, p.id limit 12`,
    };
  });

  const query = (from: string, to: string) => `/cabinet/finances?${new URLSearchParams({ from, to, ...(data.client ? { client: data.client } : {}) })}`;
  const today = data.day;
  const presets = [
    // Месяцы — по имени, как в книге: «Ноябрь», «Октябрь»; длинные периоды коротко, чтобы строка помещалась на 375.
    { label: monthName(today), from: monthStart(today), to: today },
    { label: monthName(monthStart(today, -1)), from: monthStart(today, -1), to: monthEnd(monthStart(today, -1)) },
    { label: "3 мес", from: monthStart(today, -2), to: today },
    { label: "12 мес", from: monthStart(today, -11), to: today },
  ];
  const clientName = data.client ? data.clients.find(item => item.id === data.client)?.name : null;

  const preset = presets.find(item => item.from === data.from && item.to === data.to);
  const custom = [preset ? null : range(data.from, data.to), clientName].filter(Boolean).join(" · ") || null;
  const filter = <PeriodFilter from={data.from} to={data.to} client={data.client ?? null} clients={[...data.clients]} custom={custom}
    presets={presets.map(item => ({ label: item.label, href: query(item.from, item.to), current: item === preset }))} />;

  if (!data.totals || !("months" in data)) return <div className="page">
    <PageHeader title="Финансы" subtitle="Деньги кабинета за выбранный период" />
    {filter}
    <Notice error>Проверьте даты. Начало периода должно быть раньше окончания или совпадать с ним.</Notice>
  </div>;

  const totals = data.totals as Totals;
  const previous = data.previous as Totals;
  const months = data.months!;
  const empty = [totals.receipts, totals.refunds, totals.revenue, totals.costs].every(value => value === "0");
  const noCompare = (["receipts", "refunds", "revenue", "costs", "advance", "debt"] as const).every(key => previous[key] === "0");
  const kpis: { label: string; id: string; key: keyof Totals; series: number[]; good: "up" | "down" | null; color: string; note?: string }[] = [
    { label: "Касса", id: "cash", key: "cash", series: months.map(item => Number(item.totals.cash)), good: "up", color: "var(--s1)", note: "поступления − возвраты" },
    { label: "Выручка", id: "revenue", key: "revenue", series: months.map(item => Number(item.totals.revenue)), good: "up", color: "var(--s1)", note: "оказанные услуги" },
    { label: "Остаток после затрат", id: "after-costs", key: "after_costs", series: months.map(item => Number(item.totals.after_costs)), good: "up", color: "var(--s6)", note: "выручка − препараты" },
    { label: "Авансы на конец периода", id: "period-advance", key: "advance", series: months.map(item => Number(item.totals.advance)), good: null, color: "var(--accent)", note: "обязательство перед клиентами" },
    { label: "Долги на конец периода", id: "period-debt", key: "debt", series: months.map(item => Number(item.totals.debt)), good: "down", color: "var(--bad)", note: "клиенты должны кабинету" },
  ];
  const debtors = (data.balances ?? []).filter(item => Number(item.balance) < 0);
  const advances = (data.balances ?? []).filter(item => Number(item.balance) > 0);
  const services = data.services ?? [];
  const top = services.slice(0, 5).map((item, index) => ({ label: item.name, value: Number(item.amount), color: seriesColor[index] }));
  const rest = services.slice(5).reduce((all, item) => all + Number(item.amount), 0);
  if (rest > 0) top.push({ label: "Остальное", value: rest, color: "var(--s-other)" });
  let current = 0, earlier = 0;
  const cumulative = (data.daily ?? []).map(item => ({ day: item.day, now: (current += Number(item.revenue)), before: (earlier += Number(item.previous)) }));
  const period = `${dateText(data.from)} — ${dateText(data.to)}`;
  // Последний столбец «Поступлений по месяцам» — неполный, если период кончается не в последний день месяца.
  const partialMonth = data.to !== monthEnd(data.to);

  return <div className="page">
    <PageHeader title="Финансы" subtitle={<>{period}{clientName && <> · {clientName}</>}</>} />
    {filter}
    {empty && <Banner tone="accent" icon="info">За этот период движений нет. Выберите другой период или весь кабинет.</Banner>}
    {/* Плитки стоят прямо на странице, без карточки-обёртки, как в книге (глава screen-finance). */}
    <section className="kpi-block" aria-labelledby="period-summary">
      <div className="kpi-block-head">
        <h2 id="period-summary" className="visually-hidden">Сводка за период</h2>
        <p className="small muted">{noCompare ? "Прошлого периода для сравнения нет" : `Проценты — к ${range(data.prevFrom!, data.prevTo!)}`}</p>
      </div>
      <dl className="kpis enter-list">
        {kpis.map((kpi, index) => {
          const value = Number(totals[kpi.key]), before = Number(previous[kpi.key]);
          const delta = before !== 0 ? Math.round(((value - before) / Math.abs(before)) * 100) : null;
          const good = delta === null || kpi.good === null || delta === 0 ? undefined : (delta > 0) === (kpi.good === "up");
          const shown = shortMoney(value);
          return <div className={`kpi${index === 0 ? " kpi-key" : ""}`} key={kpi.id}>
            <dt><span className="kpi-dot" style={{ background: kpi.color }} />{kpi.label}</dt>
            <dd>
              <p className="kpi-value">{shown.number}<span className="unit"> {shown.unit}</span></p>
              <p className="kpi-exact" data-testid={kpi.id}>{money(totals[kpi.key])}</p>
              <p className="kpi-delta" data-good={good === undefined ? undefined : String(good)}>
                {delta === null ? (noCompare ? null : "нет сравнения") : <><Icon name={delta > 0 ? "arrow-up-right" : delta < 0 ? "arrow-down-right" : "arrow-right"} />
                  {delta > 0 ? "+" : delta < 0 ? "−" : ""}{Math.abs(delta)} %<span className="visually-hidden"> к прошлому периоду</span></>}
              </p>
              <Sparkline values={kpi.series} color={kpi.color} label={`${kpi.label} по месяцам`} />
            </dd>
          </div>;
        })}
      </dl>
      {/* На телефоне итоги одной строкой: коротко («0,50 млн»), точная сумма — для чтения с экрана и на ноутбуке. */}
      <dl className="kpi-row kpi-row-line">
        {([["Поступления", "receipts", "receipts"], ["Возвраты", "refunds", "refunds"], ["Себестоимость", "costs", "costs"]] as const).map(([label, id, key]) => {
          const shown = shortMoney(Number(totals[key]));
          return <div key={id}><dt>{label}{id === "costs" && <span className="kpi-row-wide"> препаратов</span>}</dt><dd>
            <span className="kpi-row-short" aria-hidden="true">{shown.number} {shown.unit}</span>
            <span className="kpi-row-exact" data-testid={id}>{money(totals[key])}</span>
          </dd></div>;
        })}
      </dl>
    </section>

    <div className="cols cols-flow">
      <div className="col">
        <Section title="Выручка накопленным итогом" icon="line" description={`${period} · пунктир — ${range(data.prevFrom!, data.prevTo!)} · млн сум`}>
          {cumulative.length > 1 && !empty ? <LineChart caption="Выручка накопленным итогом по дням"
            labels={cumulative.map(item => short(item.day))}
            series={[
              { label: "Этот период", color: "var(--s1)", values: cumulative.map(item => item.day <= today ? item.now : null), area: true },
              ...(earlier > 0 ? [{ label: range(data.prevFrom!, data.prevTo!), color: "var(--ink-3)", values: cumulative.map(item => item.before), dashed: true }] : []),
            ]} /> : <div className="chart-empty"><Icon name="line" />График появится, когда в периоде будет больше одного дня.</div>}
        </Section>
        <Section title="Поступления по месяцам" icon="bars" description={`${months[0].full.toLowerCase()} — ${months.at(-1)!.full.toLowerCase()} по ${short(data.to)} · по способу оплаты, млн сум`}>
          {months.some(item => Object.keys(item.parts).length) ? <StackedBars caption="Поступления по месяцам по способам оплаты" keys={methodKeys}
            columns={months.map((item, index) => ({ label: item.label, full: index === months.length - 1 && partialMonth ? `${item.full}, по ${short(data.to)}` : item.full,
              parts: item.parts, negative: item.refunds, partial: index === months.length - 1 && partialMonth }))} /> :
            <div className="chart-empty"><Icon name="bars" />Поступлений за 12 месяцев нет.</div>}
        </Section>
        <Section className="order-4" title="Последние операции" icon="table" description="Точные суммы, до 12 последних платежей периода" flush>
          {data.operations && data.operations.length ? <div className="tbl-wrap" style={{ margin: 0, padding: "0 18px 12px" }}>
            <table className="tbl tbl-cards">
              <thead><tr><th>Дата</th><th>Клиент</th><th>Операция</th><th className="r">Сумма</th></tr></thead>
              <tbody>{data.operations.map(item => <tr key={item.id}>
                <td>{short(item.day)}</td>
                <td><Link href={`/cabinet/clients/${item.client_id}#finances`}>{item.name}</Link></td>
                <td>{item.kind === "refund" ? <Tag tone="bad">Возврат</Tag> : <Tag tone="good">{paymentMethods[item.method]}</Tag>}</td>
                <td className="r"><b className={item.kind === "refund" ? "money-neg" : undefined}>{money(item.kind === "refund" ? -BigInt(item.amount) : item.amount)}</b></td>
              </tr>)}</tbody>
            </table>
          </div> : <div style={{ padding: "0 18px 18px" }}><Empty icon="table" title="Платежей за период нет." /></div>}
        </Section>
      </div>
      <div className="col">
        <Section title="Должники" icon="debt" count={debtors.length} description={`На ${dateText(data.to)}`} flush>
          {debtors.length ? <MoneyList items={debtors} kind="debt" /> : <div style={{ padding: "0 18px 18px" }}><Empty icon="success" title="Долгов нет." /></div>}
        </Section>
        <Section title="Авансы клиентов" icon="advance" count={advances.length} description="Деньги, за которые ещё не оказаны услуги" flush>
          {advances.length ? <MoneyList items={advances} kind="advance" /> : <div style={{ padding: "0 18px 18px" }}><Empty icon="advance" title="Авансов нет." /></div>}
        </Section>
        <Section title="Выручка по услугам" icon="donut" description={period}>
          {top.length ? <Donut caption="Доли выручки по услугам" parts={top} center={`${shortMoney(Number(totals.revenue)).number} ${shortMoney(Number(totals.revenue)).unit}`} /> :
            <div className="chart-empty"><Icon name="donut" />Услуг за период нет.</div>}
        </Section>
      </div>
    </div>
  </div>;
}
