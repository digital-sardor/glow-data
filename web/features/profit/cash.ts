import type { TransactionSql } from "postgres";
import { workCalendar } from "./calendar";

export async function cashDay(sql: TransactionSql, day: string) {
  const month = day.slice(0, 7);
  const days = await workCalendar(sql, month);
  await sql`select glow.post_expenses(${month + "-01"},${days.map((d) => d.day)}::date[],${day})`;
  const [r] = await sql`select * from glow.cash_day(${day})`;
  const incoming = Number(r.incoming), outgoing = Number(r.outgoing), expenses = Number(r.expenses);
  const [last] =
    await sql`select opening_sum,expected_sum,counted_sum from glow.cash_checks where checked_on=${day} order by created_at desc,id desc limit 1`;
  const movement = incoming - outgoing - expenses;
  const difference = last ? Number(last.counted_sum) - Number(last.expected_sum) : null;
  const changed = !!last && Number(last.opening_sum) + movement !== Number(last.expected_sum);
  return {
    matched: difference === 0 && !changed,
    difference,
    changed,
    incoming,
    outgoing,
    expenses,
    movement,
    last: last
      ? {
          opening: Number(last.opening_sum),
          expected: Number(last.expected_sum),
          counted: Number(last.counted_sum),
        }
      : null,
  };
}
