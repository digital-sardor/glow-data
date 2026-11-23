import type { TransactionSql } from "postgres";
import { businessClock } from "../../lib/practice";
import { addDays, mondayOf } from "../schedule/time";

export type Milestone = { key: string; day: string; title: string };
export async function milestones(sql: TransactionSql, through: string) {
  return sql<Milestone[]>`
    with first_visits as (
      select client_id,min(visited_on) as day from glow.visits where visited_on<=${through} group by client_id
    ), ranked as (
      select day,row_number() over(order by day,client_id) as n from first_visits
    ), anniversary as (
      select min(day) as first_day,extract(year from age(${through}::date,min(day)))::int as years from first_visits
    ), reached as (
      select 'clients-'||n as key,day,
        case when n=1 then 'Первый клиент на приёме' else 'Клиентов побывало в кабинете · '||n end as title
      from ranked where n in (1,10,50,100,250,500,1000) or (n>1000 and n%1000=0)
      union all
      select 'years-'||years,(first_day+make_interval(years=>years))::date,
        case when years=1 then 'Год с первого приёма' else 'Лет с первого приёма · '||years end
      from anniversary where years>=1
    )
    select key,day::text,title from reached order by reached.day desc,key limit 6`;
}

export async function weekReport(sql: TransactionSql, selected: string) {
  const from = mondayOf(selected),
    to = addDays(from, 6);
  const { day: today } = await businessClock(sql);
  const through = to < today ? to : today;
  const parts = await sql<{ date: string; visits: number; remaining: number; revenue: string }[]>`
    with days as (select ${from}::date+i as day from generate_series(0,6) i),
    visits as (select visited_on,count(*)::int as n from glow.visits
      where visited_on between ${from} and ${through} group by visited_on),
    earned as (select recorded_on,sum(amount_sum) as amount from glow.charges
      where recorded_on between ${from} and ${through} group by recorded_on),
    booked as (select scheduled_on,count(*)::int as n from glow.appointments a
      where scheduled_on between ${from} and ${to} and status='booked' and not exists(select from glow.visits v where v.appointment_id=a.id)
      group by scheduled_on)
    select day::text as date,coalesce(v.n,0) as visits,coalesce(b.n,0) as remaining,coalesce(e.amount,0)::text as revenue
    from days left join visits v on v.visited_on=day left join earned e on e.recorded_on=day
    left join booked b on b.scheduled_on=day order by day`;
  return {
    from,
    to,
    today,
    days: [...parts],
    milestones: await milestones(sql, through),
    revenue: parts.reduce((sum, d) => sum + Number(d.revenue), 0),
    visits: parts.reduce((sum, d) => sum + d.visits, 0),
    remaining: parts.reduce((sum, d) => sum + d.remaining, 0),
  };
}
