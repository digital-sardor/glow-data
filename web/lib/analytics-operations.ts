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
