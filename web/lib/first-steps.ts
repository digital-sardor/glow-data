import type { TransactionSql } from "postgres";

/* «Начните за 5 шагов» (D-032): шаги считаются по данным кабинета, без отдельной таблицы.
   Пятый шаг — «Загляните в „Финансы“» — отмечается меткой в браузере, когда экран открыт хотя бы раз. */
export const FINANCES_SEEN = "glow-seen-finances";
/** Лента скрыта кнопкой «Скрыть» — тогда в «Сегодня» вместо неё строка «Первые шаги N из 5». */
export const STEPS_HIDDEN = "glow-steps-hidden";

export type FirstSteps = { stock: boolean; client: boolean; visit: boolean; agreement: boolean; finances: boolean; done: number; total: 5 };

export async function firstSteps(sql: TransactionSql, financesSeen: boolean): Promise<FirstSteps> {
  const [row] = await sql`select
      exists(select 1 from glow.batches) as stock,
      exists(select 1 from glow.clients) as client,
      exists(select 1 from glow.visits) as visit,
      exists(select 1 from glow.agreements) as agreement`;
  const flags = { stock: Boolean(row.stock), client: Boolean(row.client), visit: Boolean(row.visit), agreement: Boolean(row.agreement), finances: financesSeen };
  return { ...flags, done: Object.values(flags).filter(Boolean).length, total: 5 };
}
