import { cache } from "react";
import type { TransactionSql } from "postgres";
import { businessClock, cabinet, validDay } from "../../lib/practice";
import { workCalendar } from "./calendar";

export function bounds(month: string) {
  const first = month.slice(0, 7) + "-01";
  if (!validDay(first) || ![first.slice(0, 7), first].includes(month)) throw new Error("Проверьте месяц");
  const end = new Date(first + "T00:00:00Z");
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { first, last: end.toISOString().slice(0, 10) };
}

export async function serviceRates(sql: TransactionSql, first: string, last: string) {
  // Основная услуга визита получает его фактические начисления и стоимость препарата.
  return sql<{ name: string; amount: string; net: string; minutes: number; hourly: string }[]>`
    with selected as (
      select v.id,a.service_id,a.duration_minutes from glow.visits v left join glow.appointments a on a.id=v.appointment_id
      where v.visited_on between ${first} and ${last}
    ), cases as (
      select s.id as service_id,coalesce(v.duration_minutes,s.minutes) as minutes,
        coalesce(e.amount,0) as amount,coalesce(x.cost,0) as cost
      from selected v
      left join lateral (
        select sum(c.amount_sum) as amount,(array_agg(c.service_id order by c.recorded_on,c.id)
          filter(where c.reversal_of is null and c.service_id is not null))[1] as service_id
        from glow.charges c where c.visit_id=v.id and c.recorded_on<=${last}
      ) e on true
      left join lateral (
        select sum(-m.amount_delta_sum) as cost from glow.stock_movements m where m.visit_id=v.id and m.recorded_on<=${last}
      ) x on true
      join glow.services s on s.id=coalesce(e.service_id,v.service_id)
    )
    select s.name,sum(amount)::text as amount,sum(amount-cost)::text as net,
      sum(c.minutes)::int as minutes,round(sum(amount-cost)*60/sum(c.minutes))::text as hourly
    from cases c join glow.services s on s.id=c.service_id where c.minutes>0
    group by s.id order by round(sum(amount-cost)*60/sum(c.minutes)) desc,s.name`;
}

export async function stockLosses(sql: TransactionSql, from: string, to: string) {
  const [row] = await sql`select coalesce(sum(-amount_delta_sum),0) as amount from glow.stock2_movements
    where (kind='loss' or (kind='count' and (quantity_milli<0) <> (reversal_of is not null)))
      and recorded_on between ${from} and ${to}`;
  return Number(row.amount);
}

async function report(sql: TransactionSql, month: string, clock: { day: string; time: string }) {
  const today = clock.day;
  const { first, last } = bounds(month);
  const asOf = last < today ? last : today;
  const calendar = await workCalendar(sql, month);
  const dates = calendar.map((d) => d.day);
  await sql`select glow.post_expenses(${first},${dates}::date[],${asOf})`;
  // Profit uses turnover in this period only. Closing client balances are separate financial KPIs.
  // Keep the posting above ordered. Combine the independent totals into one statement.
  const [[summary], losses, rates] = await Promise.all([
    sql`with cases as (select id from glow.visits where visited_on between ${first} and ${asOf}),
      actual as (
        select coalesce(sum(amount_sum),0) as expenses,
          coalesce(sum(amount_sum) filter(where fixed),0) as fixed
        from glow.expenses where recorded_on between ${first} and ${asOf}
      ), planned as (
        select coalesce(sum(amount),0) as total,coalesce(sum(amount) filter(where fixed),0) as fixed
        from glow.expense_calendar(${first},${dates}::date[]) where day > ${asOf}
      )
      select actual.expenses, actual.fixed, planned.total as planned, planned.fixed as planned_fixed,
        (select target_sum from glow.profit_goals where month=${first}) as target_sum,
        (select coalesce(sum(amount_sum),0) from glow.charges where recorded_on between ${first} and ${asOf}) as revenue,
        (select coalesce(sum(-amount_delta_sum),0) from glow.stock_movements
          where visit_id is not null and recorded_on between ${first} and ${asOf}) as costs,
        (select count(*)::int from cases) as n,
        (select coalesce(sum(amount_sum),0) from glow.charges where visit_id in(select id from cases) and recorded_on<=${asOf})+
        (select coalesce(sum(amount_delta_sum),0) from glow.stock_movements where visit_id in(select id from cases) and recorded_on<=${asOf}) as contribution
      from actual cross join planned`,
    stockLosses(sql, first, asOf), serviceRates(sql, first, asOf)
  ]);
  const revenue = Number(summary.revenue),
    costs = Number(summary.costs),
    expenses = Number(summary.expenses);
  const gross = revenue - costs,
    budget = expenses + losses + Number(summary.planned);
  const dayCost = calendar.length ? Math.ceil((Number(summary.fixed) + Number(summary.planned_fixed)) / calendar.length) : null;
  const visitsToCover =
    dayCost === null
      ? null
      : dayCost <= 0
        ? 0
        : Number(summary.contribution) > 0 && summary.n
          ? Math.ceil((dayCost * summary.n) / Number(summary.contribution))
          : null;
  const breakEven = budget <= 0 ? 0 : gross > 0 && revenue > 0 ? Math.ceil((budget * revenue) / gross) : null;
  const [crossing] =
    budget > 0
      ? await sql`
    with entries as (
      select recorded_on as day,amount_sum as amount from glow.charges where recorded_on between ${first} and ${asOf}
      union all select recorded_on,amount_delta_sum from glow.stock_movements where visit_id is not null and recorded_on between ${first} and ${asOf}
    ), daily as (select day,sum(amount) as amount from entries group by day),
    running as (select day,sum(amount) over(order by day) as contribution from daily),
    durable as (select day,min(contribution) over(order by day rows between current row and unbounded following) as low from running)
    select min(day)::text as day from durable where low >= ${budget}`
      : [];
  const target = Number(summary.target_sum || 0);
  const remainingDays = calendar.filter((d) => d.day > today || (d.day === today && clock.time < d.end)).length;
  const gap = Math.max(0, target - revenue);
  return {
    month: first.slice(0, 7),
    first,
    last,
    asOf,
    today,
    calendar,
    revenue,
    costs,
    expenses,
    losses,
    plannedExpenses: Number(summary.planned),
    net: gross - expenses - losses,
    budget,
    dayCost,
    visitsToCover,
    breakEven,
    breakEvenDate: (crossing?.day as string | null) ?? null,
    visits: Number(summary.n),
    target,
    gap,
    remainingDays,
    dailyGoal: remainingDays ? Math.ceil(gap / remainingDays) : null,
    rates,
  };
}

export const monthProfit = cache(async (month: string) =>
  cabinet(async (sql) => report(sql, month, await businessClock(sql)))
);
export const workdayCost = async (month: string) => (await monthProfit(month)).dayCost;
export const hourIncome = async (month?: string) =>
  cabinet(async (sql) => {
    const today = (await businessClock(sql)).day;
    const { first, last } = bounds(month ?? today.slice(0, 7));
    return serviceRates(sql, first, last < today ? last : today);
  });
