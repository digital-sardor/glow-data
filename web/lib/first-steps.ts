import type { TransactionSql } from "postgres";

/* «Начните за 5 шагов» (D-032): шаги считаются по данным кабинета.
   Пятый шаг — «Загляните в „Финансы“» — отмечается в настройках кабинета (D-043), когда экран открыт хотя бы раз;
   там же — скрыта ли лента. Ключи — PREF в lib/prefs.ts. */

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
