import type { TransactionSql } from "postgres";
import { workCalendar } from "./calendar";

export async function cashDay(sql: TransactionSql, day: string) {
  const month = day.slice(0, 7);
  const days = await workCalendar(sql, month);
  await sql`select glow.post_expenses(${month + "-01"},${days.map((d) => d.day)}::date[],${day})`;
  const [r] = await sql`select * from glow.cash_day(${day})`;
  const [last] =
    await sql`select opening_sum,expected_sum,counted_sum from glow.cash_checks where checked_on=${day} order by created_at desc,id desc limit 1`;
  return {
    incoming: Number(r.incoming),
    outgoing: Number(r.outgoing),
    expenses: Number(r.expenses),
    movement: Number(r.incoming) - Number(r.outgoing) - Number(r.expenses),
    last: last
      ? {
          opening: Number(last.opening_sum),
          expected: Number(last.expected_sum),
          counted: Number(last.counted_sum),
        }
      : null,
  };
}
