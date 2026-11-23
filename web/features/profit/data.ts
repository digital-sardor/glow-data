import { cache } from "react";
import type { TransactionSql } from "postgres";
import { businessClock, cabinet, validDay } from "../../lib/practice";
import { totalsFor } from "../../lib/balances";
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
    with cases as (
      select v.id, coalesce(original.service_id,a.service_id) as service_id,
        coalesce(a.duration_minutes,s.minutes) as minutes,
        (select coalesce(sum(c.amount_sum),0) from glow.charges c
          where c.visit_id=v.id and c.recorded_on <= ${last}) as amount,
        (select coalesce(sum(-m.amount_delta_sum),0)
          from glow.stock_movements m where m.visit_id=v.id and m.recorded_on <= ${last}) as cost
      from glow.visits v left join glow.appointments a on a.id=v.appointment_id
      left join lateral (select service_id from glow.charges where visit_id=v.id and reversal_of is null
        and service_id is not null order by recorded_on,id limit 1) original on true
      left join glow.services s on s.id=coalesce(original.service_id,a.service_id)
      where v.visited_on between ${first} and ${last}
    )
    select s.name,sum(amount)::text as amount,sum(amount-cost)::text as net,
      sum(c.minutes)::int as minutes, round(sum(amount-cost)*60/sum(c.minutes))::text as hourly
    from cases c join glow.services s on s.id=c.service_id where c.minutes > 0
    group by s.id order by round(sum(amount-cost)*60/sum(c.minutes)) desc,s.name`;
}

export async function report(sql: TransactionSql, month: string, today: string, days = workCalendar(sql, month)) {
  const { first, last } = bounds(month);
  const asOf = last < today ? last : today;
  const calendar = await days;
  const dates = calendar.map(d => d.day);
  await sql`select glow.post_expenses(${first},${dates}::date[],${asOf})`;
  const summary = await totalsFor(sql, null, first, asOf);
  const [op] = await sql`select coalesce(sum(amount_sum),0) as total,
    coalesce(sum(amount_sum) filter(where fixed),0) as fixed from glow.expenses where recorded_on between ${first} and ${asOf}`;
  const [plan] = await sql`select coalesce(sum(amount),0) as total,coalesce(sum(amount) filter(where fixed),0) as fixed
    from glow.expense_calendar(${first},${dates}::date[]) where day > ${asOf}`;
  const [visits] = await sql`select count(*)::int as n from glow.visits where visited_on between ${first} and ${asOf}`;
  const [goal] = await sql`select target_sum from glow.profit_goals where month=${first}`;
  const rates = await serviceRates(sql, first, asOf);
  const revenue = Number(summary.revenue), costs = Number(summary.costs), expenses = Number(op.total);
  const gross = revenue - costs, budget = expenses + Number(plan.total);
  const dayCost = calendar.length ? Math.ceil((Number(op.fixed) + Number(plan.fixed)) / calendar.length) : null;
  const visitsToCover = dayCost === null ? null : dayCost <= 0 ? 0 :
    gross > 0 && visits.n ? Math.ceil(dayCost * visits.n / gross) : null;
  const breakEven = budget <= 0 ? 0 : gross > 0 && revenue > 0 ? Math.ceil(budget * revenue / gross) : null;
  const [crossing] = budget > 0 ? await sql`
    with entries as (
      select recorded_on as day,amount_sum as amount from glow.charges where recorded_on between ${first} and ${asOf}
      union all select recorded_on,amount_delta_sum from glow.stock_movements where visit_id is not null and recorded_on between ${first} and ${asOf}
    ), daily as (select day,sum(amount) as amount from entries group by day),
    running as (select day,sum(amount) over(order by day) as contribution from daily),
    durable as (select day,min(contribution) over(order by day rows between current row and unbounded following) as low from running)
    select min(day)::text as day from durable where low >= ${budget}` : [];
  const target = Number(goal?.target_sum || 0);
  const remainingDays = calendar.filter(d => d.day >= today).length;
  const gap = Math.max(0, target - revenue);
  return { month: first.slice(0,7), first, last, asOf, today, calendar, revenue, costs, expenses, net: gross-expenses,
    budget, dayCost, visitsToCover, breakEven, breakEvenDate: crossing?.day as string | null ?? null, visits: Number(visits.n),
    target, gap, remainingDays, dailyGoal: remainingDays ? Math.ceil(gap / remainingDays) : null, rates };
}

export const monthProfit = cache(async (month: string) => cabinet(async sql => report(sql, month, (await businessClock(sql)).day)));
export const workdayCost = async (month: string) => (await monthProfit(month)).dayCost;
export const hourIncome = async (month?: string) => cabinet(async sql => {
  const today = (await businessClock(sql)).day;
  const { first, last } = bounds(month ?? today.slice(0,7));
  return serviceRates(sql,first,last < today ? last : today);
});
