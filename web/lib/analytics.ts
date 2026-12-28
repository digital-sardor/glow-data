import { workHours } from "../features/schedule/data";
import { scheduleFor, type ScheduleRules } from "../features/schedule/time";
import type { TransactionSql } from "postgres";
import { addDays, length, monthEnd, monthStart, type Range } from "./periods";

/* «Аналитика» (D-035). Только чтение: все запросы идут внутри cabinet() — общее ограничение кабинетом.
   Определения (их же пересчитывает tests/analytics.mjs по демо-данным):
   - визит — закрытый приём (glow.visits), дата — visited_on, час — время записи, по которой он закрыт;
   - цена визита — сумма начислений визита (glow.charges с этим visit_id, исправления до конца выбранного отрезка вычитаются);
   - выручка месяца — начисления по дате записи, как в «Финансах»; касса — поступления минус возвраты;
   - новый клиент месяца — его первый визит в кабинете пришёлся на этот месяц;
   - ступени цен — трети цен визитов периода: дешёвые ≤ нижней границы, дорогие > верхней, остальное — средние. */

export const MIN_VISITS = 30;          // меньше — вывод блока не делаем, пишем «данных мало»
export const MIN_HYPOTHESIS = 60;      // для проверки «первая половина месяца» нужно больше наблюдений
export const MIN_MONTH_VISITS = 8;     // месяц с меньшим числом визитов не берём в «самый дорогой / дешёвый»
export const RETURN_DAYS = 60;
export const LAPSED_DAYS = 90;

export const monthNames = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];
export const monthShort = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
export const monthIn = ["январе", "феврале", "марте", "апреле", "мае", "июне", "июле", "августе", "сентябре", "октябре", "ноябре", "декабре"];
export const weekdayNames = ["понедельник", "вторник", "среда", "четверг", "пятница", "суббота", "воскресенье"];
export const weekdayShort = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

type VisitRow = { minutes: number | null; id: string; client: string; day: string; hour: number | null; price: number; cost: number; service: string | null };

export type MonthRow = {
  month: string; label: string; full: string; /** «в ноябре 2026» */ inFull: string; partial: boolean;
  clients: number; visits: number; fresh: number; returning: number;
  revenue: number; cash: number; check: number | null; perClient: number | null;
  tiers: [number, number, number];
};
export type Tier = { key: "low" | "mid" | "high"; label: string; visits: number };
export type DayRow = { day: number; visits: number; revenue: number; months: number };
export type PartRow = { label: string; visits: number; revenue: number; days: number };
export type ServiceRow = { minutes: number | null; id: string; name: string; count: number; revenue: number; avg: number | null; cost: number; after: number };
export type SourceRow = { label: string; fresh: number; clients: number; revenue: number };

export type Hypothesis = {
  verdict: "few" | "yes" | "no" | "opposite";
  visits: number; firstVisits: number; firstRevenue: number; revenue: number;
  firstDays: number; days: number; ratePerDayFirst: number; ratePerDaySecond: number;
};

export type Analytics = Awaited<ReturnType<typeof analyticsFor>>;

const percentile = (sorted: number[], part: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(part * sorted.length) - 1))];
const median = (values: number[]) => {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : Math.round((sorted[middle - 1] + sorted[middle]) / 2);
};
const weekday = (day: string) => (new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const dayList = (range: Range) => Array.from({ length: length(range) }, (_, index) => addDays(range.from, index));

/** Цены визитов → ступени. Возвращает границы и функцию «в какую ступень попал визит». */
export function priceTiers(prices: number[]) {
  const sorted = prices.filter(price => price > 0).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const low = percentile(sorted, 1 / 3), high = percentile(sorted, 2 / 3);
  const tierOf = (price: number) => price <= low ? 0 : price > high ? 2 : 1;
  return { low, high, tierOf };
}

/** Проверка «в первой половине месяца приходят чаще»: доля визитов против доли дней, z-проверка доли (95 %). */
export function hypothesisFor(visits: { day: string; price: number }[], range: Range, rules?: ScheduleRules): Hypothesis {
  const observedDays=new Set(visits.map(v=>v.day));
  const days = dayList(range).filter(day=>{
    if (!rules || observedDays.has(day))return true;
    const plan=scheduleFor(day,rules);
    return !!plan.hours || (!rules.weekly.length && !plan.off);
  });
  const firstDays = days.filter(day => Number(day.slice(8)) <= 15).length;
  const first = visits.filter(visit => Number(visit.day.slice(8)) <= 15);
  const revenue = visits.reduce((all, visit) => all + visit.price, 0);
  const result = {
    visits: visits.length, firstVisits: first.length, revenue,
    firstRevenue: first.reduce((all, visit) => all + visit.price, 0),
    firstDays, days: days.length,
    ratePerDayFirst: firstDays ? first.length / firstDays : 0,
    ratePerDaySecond: days.length - firstDays ? (visits.length - first.length) / (days.length - firstDays) : 0,
  };
  if (visits.length < MIN_HYPOTHESIS || firstDays === 0 || firstDays === days.length || !first.length || first.length===visits.length ||
      Math.min(firstDays,days.length-firstDays)*visits.length/days.length<5) return { verdict: "few", ...result };
  const expected = firstDays / days.length, observed = first.length / visits.length;
  const z = (observed - expected) / Math.sqrt((expected * (1 - expected)) / visits.length);
  return { verdict: z >= 1.96 ? "yes" : z <= -1.96 ? "opposite" : "no", ...result };
}

async function visitsIn(sql: TransactionSql, range: Range) {
  const rows = await sql<{ minutes:number|null; id: string; client: string; day: string; hour: number | null; price: string; cost: string; service: string | null }[]>`
    with selected as materialized (
      select id,client_id,visited_on,appointment_id from glow.visits where visited_on between ${range.from} and ${range.to}
    ), prices as (
      select visit_id, sum(amount_sum) as price,
        (array_agg(k.service_id order by k.recorded_on,k.id) filter (where reversal_of is null and service_id is not null))[1] as service
      from glow.charges k join selected v on v.id=k.visit_id where k.recorded_on<=${range.to} group by visit_id
    ), costs as (
      select visit_id, sum(-amount_delta_sum) as cost
      from glow.stock2_movements m join selected v on v.id=m.visit_id where m.recorded_on<=${range.to} group by visit_id
    )
    select v.id, a.duration_minutes as minutes, v.client_id as client, v.visited_on::text as day, extract(hour from a.scheduled_at)::int as hour,
      coalesce(p.price, 0)::text as price, coalesce(c.cost, 0)::text as cost, coalesce(p.service, a.service_id) as service
    from selected v
    left join glow.appointments a on a.id = v.appointment_id
    left join prices p on p.visit_id = v.id
    left join costs c on c.visit_id = v.id
    order by v.visited_on, a.scheduled_at nulls last`;
  return rows.map<VisitRow>(row => ({ ...row, price: Number(row.price), cost: Number(row.cost) }));
}

/** Короткие итоги отрезка — для плиток «Главного» и сравнения. */
export async function periodTotals(sql: TransactionSql, range: Range) {
  const [row] = await sql<{ visits: number; clients: number; client_days: number; revenue: string; price: string }[]>`
    with selected as materialized (
      select id,client_id,visited_on from glow.visits where visited_on between ${range.from} and ${range.to}
    )
    select count(*)::int as visits, count(distinct client_id)::int as clients,
      count(distinct (client_id, visited_on))::int as client_days,
      (select coalesce(sum(amount_sum), 0) from glow.charges where recorded_on between ${range.from} and ${range.to})::text as revenue,
      (select coalesce(sum(c.amount_sum), 0) from glow.charges c join selected v on v.id = c.visit_id
        where c.recorded_on<=${range.to})::text as price
    from selected`;
  const revenue = Number(row.revenue);
  return { visits: row.visits, clients: row.clients, clientDays: row.client_days, revenue, check: row.visits ? Math.round(Number(row.price) / row.visits) : null };
}

export async function analyticsFor(sql: TransactionSql, range: Range, today: string) {
  const byDay = length(range) <= 31;
  const [visits, firsts, money, clients, services, history, upcoming] = await Promise.all([
    visitsIn(sql, range),
    sql<{ client: string; first: string }[]>`select client_id as client, min(visited_on)::text as first from glow.visits group by client_id`,
    sql<{ period: string; revenue: string; cash: string; entries: number }[]>`
      with r as (
        select recorded_on, amount_sum as revenue, 0::bigint as cash from glow.charges where recorded_on between ${range.from} and ${range.to}
        union all
        select recorded_on, 0, case kind when 'receipt' then amount_sum else -amount_sum end from glow.payments where recorded_on between ${range.from} and ${range.to})
      select to_char(recorded_on, ${byDay ? "YYYY-MM-DD" : "YYYY-MM"}::text) as period,
        sum(revenue)::text as revenue, sum(cash)::text as cash, count(*)::int as entries from r group by 1`,
    sql<{ id: string; name: string; source: string; archived: boolean }[]>`select id, name, source, archived_at is not null as archived from glow.clients`,
    sql<{ id: string; name: string }[]>`select id, name from glow.services`,
    sql<{ client: string; days: string[]; visits: number; total: string }[]>`
      with history as (
        select client_id,array_agg(distinct visited_on::text order by visited_on::text) as days,
          count(*)::int as visits,max(visited_on) as last from glow.visits where visited_on<=${today} group by client_id
      ), lapsed_sums as (
        select v.client_id,sum(c.amount_sum) as total from history h join glow.visits v on v.client_id=h.client_id
        join glow.charges c on c.visit_id=v.id where h.last<=${addDays(today,-LAPSED_DAYS)} and v.visited_on<=${today} and c.recorded_on<=${today}
        group by v.client_id
      )
      select h.client_id as client,h.days,h.visits,coalesce(s.total,0)::text as total
      from history h left join lapsed_sums s on s.client_id=h.client_id order by h.client_id`,
    sql<{ client: string }[]>`
      select distinct a.client_id as client from glow.appointments a
      where a.scheduled_on >= ${today} and a.status = 'booked' and not exists (select 1 from glow.visits v where v.appointment_id = a.id)`,
  ]);

  const firstOf = new Map(firsts.map(row => [row.client, row.first]));
  const serviceName = new Map(services.map(row => [row.id, row.name]));
  const clientById = new Map(clients.map(row => [row.id, row]));
  const tiers = priceTiers(visits.map(visit => visit.price));

  // 1. Месяцы.
  const months: string[] = [];
  for (let month = monthStart(range.from); month <= range.to; month = monthStart(month, 1)) months.push(month);
  const moneyOf = new Map<string, { revenue: number; cash: number }>();
  for (const row of money) {
    const key = row.period.slice(0,7);
    const item = moneyOf.get(key) ?? { revenue: 0, cash: 0 };
    item.revenue += Number(row.revenue);
    item.cash += Number(row.cash);
    moneyOf.set(key, item);
  }
  // За один проход распределяем визиты по месяцам и дням.
  const monthly = new Map<string, VisitRow[]>();
  const dailyVisits = new Map<string, { count: number; clients: Set<string> }>();
  for (const visit of visits) {
    const key = visit.day.slice(0, 7);
    const group = monthly.get(key);
    if (group) group.push(visit);
    else monthly.set(key, [visit]);
    let dailyGroup = dailyVisits.get(visit.day);
    if (!dailyGroup) {
      dailyGroup = { count: 0, clients: new Set<string>() };
      dailyVisits.set(visit.day, dailyGroup);
    }
    dailyGroup.count++;
    dailyGroup.clients.add(visit.client);
  }
  const daily = byDay ? dayList(range).map(date => {
    const own = dailyVisits.get(date);
    const amounts = money.find(row => row.period === date);
    return { date, clients: own?.clients.size ?? 0, visits: own?.count ?? 0, cash: Number(amounts?.cash ?? 0), revenue: Number(amounts?.revenue ?? 0) };
  }) : [];
  const monthRows: MonthRow[] = months.map(month => {
    const key = month.slice(0, 7);
    const own = monthly.get(key) ?? [];
    const people = new Set(own.map(visit => visit.client));
    const fresh = [...people].filter(client => {
      const first = firstOf.get(client);
      return first && first >= range.from && first.startsWith(key);
    }).length;
    const price = own.reduce((all, visit) => all + visit.price, 0);
    const counts: [number, number, number] = [0, 0, 0];
    if (tiers) for (const visit of own) if (visit.price > 0) counts[tiers.tierOf(visit.price)]++;
    const index = Number(month.slice(5, 7)) - 1;
    return {
      month, label: monthShort[index], full: `${monthNames[index]} ${month.slice(0, 4)}`, inFull: `${monthIn[index]} ${month.slice(0, 4)}`,
      partial: monthEnd(month) > range.to || month < range.from,
      clients: people.size, visits: own.length, fresh, returning: people.size - fresh,
      revenue: moneyOf.get(key)?.revenue ?? 0, cash: moneyOf.get(key)?.cash ?? 0,
      check: own.length ? Math.round(price / own.length) : null,
      perClient: people.size ? Math.round((moneyOf.get(key)?.revenue ?? 0) / people.size) : null,
      tiers: counts,
    };
  });

  // 2. Цены: ступени и услуги дорогих месяцев.
  const tierList: Tier[] = tiers ? [
    { key: "low", label: `до ${tiers.low.toLocaleString("ru-RU")}`, visits: monthRows.reduce((all, row) => all + row.tiers[0], 0) },
    { key: "mid", label: `${tiers.low.toLocaleString("ru-RU")}–${tiers.high.toLocaleString("ru-RU")}`, visits: monthRows.reduce((all, row) => all + row.tiers[1], 0) },
    { key: "high", label: `дороже ${tiers.high.toLocaleString("ru-RU")}`, visits: monthRows.reduce((all, row) => all + row.tiers[2], 0) },
  ] : [];
  const priced = monthRows.filter(row => row.visits >= MIN_MONTH_VISITS && row.check !== null);
  const byCheck = [...priced].sort((a, b) => (b.check ?? 0) - (a.check ?? 0));
  const topServices = (month: string) => {
    const sums = new Map<string, number>();
    for (const visit of monthly.get(month.slice(0, 7)) ?? []) if (visit.service) sums.set(visit.service, (sums.get(visit.service) ?? 0) + visit.price);
    return [...sums].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([id, value]) => ({ name: serviceName.get(id) ?? "Без услуги", value }));
  };

  // 3. Часть месяца.
  const days = dayList(range);
  const dayRows: DayRow[] = Array.from({ length: 31 }, (_, index) => ({ day: index + 1, visits: 0, revenue: 0, months: 0 }));
  for (const day of days) dayRows[Number(day.slice(8)) - 1].months++;
  for (const visit of visits) { const row = dayRows[Number(visit.day.slice(8)) - 1]; row.visits++; row.revenue += visit.price; }
  const part = (label: string, test: (n: number) => boolean): PartRow => {
    const rows = dayRows.filter(row => test(row.day));
    return {
      label, days: rows.reduce((n, row) => n + row.months, 0),
      visits: rows.reduce((n, row) => n + row.visits, 0),
      revenue: rows.reduce((n, row) => n + row.revenue, 0),
    };
  };
  const decades = [part("1–10", n => n <= 10), part("11–20", n => n > 10 && n <= 20), part("21–31", n => n > 20)];
  const halves = [part("1–15", n => n <= 15), part("16–31", n => n > 15)];
  const hypothesis = hypothesisFor(visits, range, await workHours(range.from,range.to,sql));
  const weekdayVisits = Array<number>(7).fill(0);
  const weekdayHours = Array.from({length:7}, () => Array<number>(24).fill(0));
  for (const visit of visits) {
    const day = weekday(visit.day);
    weekdayVisits[day]++;
    if (visit.hour !== null) weekdayHours[day][visit.hour]++;
  }
  const calendar = monthRows.map(row => ({
    label: row.label, full: row.full,
    values: Array.from({ length: 31 }, (_, index) => {
      const day = `${row.month.slice(0, 8)}${String(index + 1).padStart(2, "0")}`;
      if (Number(monthEnd(row.month).slice(8)) < index + 1 || day < range.from || day > range.to) return null;
      return dailyVisits.get(day)?.count ?? 0;
    }),
  }));

  // 4. Дни недели и часы.
  const weekdayCount = Array(7).fill(0) as number[];
  for (const day of days) weekdayCount[weekday(day)]++;
  const hours = Array.from({ length: 24 }, (_, hour) => hour).filter(hour => weekdayHours.some(row => row[hour] > 0));
  const hourFrom = hours.length ? Math.min(...hours) : 9, hourTo = hours.length ? Math.max(...hours) : 18;
  const week = weekdayShort.map((label, index) => ({
    label, name: weekdayNames[index], days: weekdayCount[index],
    visits: weekdayVisits[index],
    hours: Array.from({ length: hourTo - hourFrom + 1 }, (_, h) => weekdayHours[index][hourFrom + h]),
  }));

  // 5. Клиенты.
  const neighbors = new Map<string, Map<string, { before?: string; after?: string }>>();
  for (const row of history) {
    neighbors.set(row.client, new Map(row.days.map((day,index) => [day, { before: row.days[index-1], after: row.days[index+1] }])));
  }
  const cutoff = addDays(today, -RETURN_DAYS);
  let returnBase = 0, returned = 0;
  const gaps: number[] = [];
  for (const visit of visits) {
    const nearby = neighbors.get(visit.client)?.get(visit.day);
    if (visit.day <= cutoff) { returnBase++; if (nearby?.after && daysBetween(visit.day, nearby.after) <= RETURN_DAYS) returned++; }
    if (nearby?.before) gaps.push(daysBetween(nearby.before, visit.day));
  }
  const revenueByClient = new Map<string, number>();
  for (const visit of visits) revenueByClient.set(visit.client, (revenueByClient.get(visit.client) ?? 0) + visit.price);
  // Один человек — одно наблюдение. Повтор в другой день можно увидеть
  // за пределами отчётного периода, но только до сегодняшней даты.
  const acquisition = { first: 0, eligible: 0, returned: 0, pending: 0 };
  for (const client of revenueByClient.keys()) {
    const first = firstOf.get(client);
    if (!first || first < range.from || first > range.to) continue;
    acquisition.first++;
    if (first > cutoff) { acquisition.pending++; continue; }
    acquisition.eligible++;
    const next = neighbors.get(client)?.get(first)?.after;
    if (next && daysBetween(first,next) <= RETURN_DAYS) acquisition.returned++;
  }
  const ranked = [...revenueByClient.values()].sort((a, b) => b - a);
  const topCount = Math.ceil(ranked.length * 0.2);
  const priceTotal = ranked.reduce((all, value) => all + value, 0);
  const topShare = { clients: ranked.length, top: topCount, revenue: priceTotal, topRevenue: ranked.slice(0, topCount).reduce((all, value) => all + value, 0) };
  const sources = new Map<string, SourceRow>();
  for (const [client, revenue] of revenueByClient) {
    const label = clientById.get(client)?.source.trim() || "Не указан";
    const row = sources.get(label) ?? { label, fresh: 0, clients: 0, revenue: 0 };
    row.clients++; row.revenue += revenue;
    const first = firstOf.get(client);
    if (first && first >= range.from && first <= range.to) row.fresh++;
    sources.set(label, row);
  }
  const lapsedCut = addDays(today, -LAPSED_DAYS);
  const waiting = new Set(upcoming.map(row => row.client));
  const lapsed = history.map(row => ({
    id: row.client, name: clientById.get(row.client)?.name ?? "", last: row.days[row.days.length-1], visits: row.visits,
    total: Number(row.total),
  })).filter(item => item.last <= lapsedCut && !waiting.has(item.id) && !clientById.get(item.id)?.archived).sort((a, b) => b.total - a.total);

  // 6. Услуги.
  const serviceRows = new Map<string, ServiceRow>();
  for (const visit of visits) {
    const id = visit.service ?? "none";
    const row = serviceRows.get(id) ?? { id, minutes:0, name: serviceName.get(id) ?? "Без услуги", count: 0, revenue: 0, avg: null, cost: 0, after: 0 };
    row.minutes = row.minutes!==null && visit.minutes && visit.minutes>0 ? row.minutes+visit.minutes : null;
    row.count++; row.revenue += visit.price; row.cost += visit.cost; row.after = row.revenue - row.cost; row.avg = Math.round(row.revenue / row.count);
    serviceRows.set(id, row);
  }
  const serviceList = [...serviceRows.values()].sort((a, b) => b.revenue - a.revenue);
  const seasons = serviceList.slice(0, 6).map(service => ({
    label: service.name, full: service.name,
    values: monthRows.map(row => (monthly.get(row.month.slice(0, 7)) ?? [])
      .reduce((count, visit) => count + Number((visit.service ?? "none") === service.id), 0)),
  }));

  return {
    durationSamples: [30,60,90].map(minutes=>{
      const cases = visits.filter(visit=>visit.minutes===minutes);
      return { minutes, n:cases.length, total:cases.reduce((sum, visit)=>sum+visit.price,0) };
    }),
    visits: visits.length, clientsSeen: revenueByClient.size,
    // Те же определения, что у periodTotals. Выручка по дате начисления, чек по визитам.
    totals: {
      visits: visits.length, clients: revenueByClient.size,
      clientDays: [...dailyVisits.values()].reduce((n, row) => n + row.clients.size, 0),
      revenue: monthRows.reduce((n, row) => n + row.revenue, 0),
      check: visits.length ? Math.round(priceTotal / visits.length) : null,
    },
    daily, movements: money.reduce((n, row) => n + row.entries, 0),
    months: monthRows, tiers: tierList, bounds: tiers ? { low: tiers.low, high: tiers.high } : null,
    dearest: byCheck[0] ? { ...byCheck[0], services: topServices(byCheck[0].month) } : null,
    cheapest: byCheck.length > 1 ? byCheck[byCheck.length - 1] : null, pricedMonths: priced.length,
    dayRows, decades, halves, hypothesis, calendar,
    week, hourFrom, hourTo, timedVisits: visits.reduce((count,v)=>count+Number(v.hour!==null),0),
    acquisition, returns: { base: returnBase, returned }, interval: median(gaps), gaps: gaps.length, topShare,
    sources: [...sources.values()].sort((a, b) => b.revenue - a.revenue), lapsed,
    services: serviceList, seasons,
  };
}
