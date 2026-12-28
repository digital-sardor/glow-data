import type { TransactionSql } from "postgres";
import { workHours } from "../schedule/data";
import { dateRange, monthRange, scheduleFor } from "../schedule/time";

export async function postOutstandingExpenses(sql: TransactionSql, today: string) {
  // Даже после перерыва в несколько месяцев журнал должен содержать все наступившие повторы.
  // Do not let a new workday rule enter between selecting the calendar and marking it posted.
  await sql`select glow.lock_cabinet()`;
  const months = await sql<{ month: string; workdays: boolean }[]>`
    select m.day::date::text as month, bool_or(r.cadence='workday') as workdays
    from glow.expense_rules r cross join lateral generate_series(
      date_trunc('month',r.starts_on::timestamp),
      date_trunc('month',least(${today}::date,coalesce(r.stopped_on-1,${today}::date))::timestamp),
      interval '1 month') m(day)
    left join glow.expense_posting_months posted on posted.rule_id=r.id and posted.month=m.day::date
    where r.starts_on<=${today} and (posted.through_day is null or posted.through_day <
      least(${today}::date,(m.day+interval '1 month - 1 day')::date,coalesce(r.stopped_on-1,${today}::date)))
    group by m.day order by m.day`;
  if (!months.length) return;
  const rules = months.some((m) => m.workdays) ? await workHours(months[0].month, today, sql, true) : null;
  const postings = months.map(({ month, workdays }) => {
    const end = monthRange(month.slice(0, 7)).to;
    const days =
      rules && workdays
        ? dateRange(month, end < today ? end : today).filter((day) => scheduleFor(day, rules).hours)
        : [];
    return { month, days };
  });
  await sql`select glow.post_expenses(x.month,x.days,${today}) from
    jsonb_to_recordset(${sql.json(postings)}::jsonb) x(month date,days date[]) order by x.month`;
}
