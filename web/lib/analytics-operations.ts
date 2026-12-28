import type { TransactionSql } from "postgres";
import type { Range } from "./periods";
import { stockLosses } from "../features/profit/data";
import { schedulePeriod } from "../features/schedule/data";
import { addDays, freeIntervals, minutesOf, timeOf } from "../features/schedule/time";

// Отчёт только читает проведённые операции. Расходы из плана не проводим.
export async function recordedCosts(sql: TransactionSql, {from,to}: Range) {
  const [row] = await sql<{materials:string; expenses:string; entries:number}[]>`
    with ledger as (
      select case when visit_id is not null then -amount_delta_sum else 0 end as materials,
        0::bigint as expenses from glow.stock2_movements
        where recorded_on between ${from} and ${to} and (visit_id is not null or kind in ('loss','count'))
      union all select 0, amount_sum from glow.expenses where recorded_on between ${from} and ${to}
    )
    select coalesce(sum(materials),0)::text as materials,coalesce(sum(expenses),0)::text as expenses,
      count(*)::int as entries from ledger`;
  return { materials:Number(row.materials), expenses:Number(row.expenses), entries:row.entries,
    losses:await stockLosses(sql,from,to) };
}

// Считаем объединение занятых интервалов внутри графика. Прошедшие
// минуты сегодняшнего дня исключаем из числителя и знаменателя.
export async function nextWeek(sql: TransactionSql, today: string) {
  const end=addDays(today,6);
  const {days,clock}=await schedulePeriod(sql,today,end);
  let available=0, total=0;
  const gaps:{date:string;start:string;end:string;minutes:number}[]=[];
  for(const day of days){
    if(!day.hours || day.date<clock.day)continue;
    const earliest=day.date===clock.day ? minutesOf(clock.time)+1 : 0;
    total+=Math.max(0,minutesOf(day.hours.to)-Math.max(earliest,minutesOf(day.hours.from)));
    for(const gap of freeIntervals(day.hours,day.busy,earliest)){
      available+=gap.end-gap.start;
      const start=Math.ceil(gap.start/5)*5;
      if(start<gap.end)gaps.push({date:day.date,start:timeOf(start),end:timeOf(gap.end),minutes:gap.end-start});
    }
  }
  const choices=[30,60,90].map(minutes=>{
    const usable=gaps.filter(gap=>gap.minutes>=minutes);
    return {minutes, count:usable.length, slots:usable.slice(0,3).map(gap=>({
      date:gap.date, start:gap.start, end:timeOf(minutesOf(gap.start)+minutes)
    }))};
  });
  return {today,end,total,available,choices};
}
export type RecordedCosts = Awaited<ReturnType<typeof recordedCosts>>;
export type WeekAvailability = Awaited<ReturnType<typeof nextWeek>>;

// Срез текущего месяца. Дата кабинета передана отчётом, время — по Ташкенту.
// Пересекающиеся отмены и занятые заново интервалы не оцениваем дважды.
export async function monthPipeline(sql: TransactionSql, today: string) {
  const [row] = await sql<{
    earned:string; planned:string; missing:number; upcoming:number; cancelled:number; absent:number;
    replaced:number; partial:number; ambiguous:number; unpriced:number; vacant:string; firstDay:string|null;
  }[]>`
    with period as (
      select ${today}::date as d, date_trunc('month',${today}::date)::date as first,
        (date_trunc('month',${today}::date)+interval '1 month - 1 day')::date as last,
        (now() at time zone 'Asia/Tashkent')::time as clock
    ), slots as materialized (
      select a.id,a.status,a.scheduled_on as day,a.visit_id,
        a.scheduled_on>p.d or (a.scheduled_on=p.d and a.scheduled_at>=p.clock) as future,
        tsrange(a.scheduled_on+a.scheduled_at,
          a.scheduled_on+a.scheduled_at+make_interval(mins=>coalesce(a.duration_minutes,a.service_minutes,60)),'[)') as span,
        case when a.visit_id is null then coalesce(step.estimate_sum,
          glow.service_price_on(coalesce(a.service_id,step.service_id),a.scheduled_on)) end as price
      from period p cross join lateral glow.scheduled_rows(p.first,p.last) a
      join glow.appointments booking on booking.id=a.id
      left join glow.plan_steps step on step.id=booking.plan_step_id
    ), lost as (
      select s.*,coalesce((select range_agg(r.span) @> s.span from slots r where r.status='booked' and r.span && s.span),false) as covered,
        exists(select from slots r where r.status='booked' and r.span && s.span) as taken,
        exists(select from slots r where r.id<>s.id and r.status<>'booked' and r.span && s.span) as overlap
      from slots s where s.status in ('cancelled','no_show') and not s.future and s.visit_id is null
    ), pending as (
      select * from slots where status='booked' and future and visit_id is null
    )
    select (select coalesce(sum(amount_sum),0)::text from glow.charges,period where recorded_on between first and d) as earned,
      (select coalesce(sum(price),0)::text from pending) as planned,
      (select count(*)::int from pending where price is null) as missing,
      (select count(*)::int from pending) as upcoming,
      (select min(day)::text from pending where price is null) as "firstDay",
      count(*) filter(where status='cancelled')::int as cancelled,
      count(*) filter(where status='no_show')::int as absent,
      count(*) filter(where covered)::int as replaced,
      count(*) filter(where taken and not covered)::int as partial,
      count(*) filter(where not taken and overlap)::int as ambiguous,
      count(*) filter(where not taken and not overlap and price is null)::int as unpriced,
      coalesce(sum(price) filter(where not taken and not overlap),0)::text as vacant
    from lost`;
  return row;
}
export type Pipeline = Awaited<ReturnType<typeof monthPipeline>>;
