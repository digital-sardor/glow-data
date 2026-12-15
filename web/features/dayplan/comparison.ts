import type { TransactionSql } from "postgres";
import { addDays } from "../schedule/time";

type Segment = {name:string; recent:string; earlier:string; n:number};
export function strongestChange(rows:Segment[], current:number, previous:number, direction:1|-1) {
  if(!current || !previous)return null;
  const ranked=rows.filter(r=>r.n>=3).map(r=>({
    name:r.name,change:Math.round(Number(r.recent)/current-Number(r.earlier)/previous)
  })).filter(r=>direction*r.change>0).sort((a,b)=>direction*(b.change-a.change));
  return ranked[0]??null;
}

export async function explainPeriods(sql:TransactionSql,date:string,expenses:boolean,services:boolean){
  const from=addDays(date,-27),prior=addDays(date,-55);
  const [people,spend,items]=await Promise.all([
    sql<{fresh:number;previous:number;year:number}[]>`
      with history as (select client_id,min(visited_on) first_day,
        bool_or(visited_on between ${date}::date-391 and ${date}::date-364) year_ago
        from glow.visits where visited_on<=${date} group by client_id)
      select count(*) filter(where first_day>=${from})::int fresh,
        count(*) filter(where first_day>=${prior} and first_day<${from})::int previous,
        count(*) filter(where year_ago)::int as year from history`,
    expenses ? sql<Segment[]>`
      select category as name,count(*)::int as n,
        coalesce(sum(amount_sum) filter(where recorded_on>=${from}),0)::text recent,
        coalesce(sum(amount_sum) filter(where recorded_on<${from}),0)::text earlier
      from glow.expenses where recorded_on between ${prior} and ${date} group by category` : [],
    services ? sql<Segment[]>`
      with totals as (
        select v.id,v.visited_on>=${from} as current_period,
          coalesce((array_agg(c.service_id order by c.recorded_on,c.id)
            filter(where c.reversal_of is null and c.service_id is not null))[1],a.service_id) service,
          coalesce(sum(c.amount_sum),0) amount
        from glow.visits v left join glow.appointments a on a.id=v.appointment_id
        left join glow.charges c on c.visit_id=v.id and c.recorded_on<=
          case when v.visited_on>=${from} then ${date}::date else ${from}::date-1 end
        where v.visited_on between ${prior} and ${date} group by v.id,v.visited_on,a.service_id
      )
      select coalesce(s.name,'Без услуги') as name,count(*)::int as n,
        coalesce(sum(amount) filter(where current_period),0)::text recent,
        coalesce(sum(amount) filter(where not current_period),0)::text earlier
      from totals t left join glow.services s on s.id=t.service group by t.service,s.name` : [],
  ]);
  const expense=spend.map(r=>({name:r.name,delta:Number(r.recent)-Number(r.earlier)}))
    .filter(r=>r.delta>0).sort((a,b)=>b.delta-a.delta)[0];
  return {people:people[0],items,expense,
    expenses:spend.reduce((sum,r)=>sum+Number(r.recent),0),
    older:spend.reduce((sum,r)=>sum+Number(r.earlier),0)};
}
