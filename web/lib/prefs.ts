import type { TransactionSql } from "postgres";

/* Настройки кабинета (D-043): то, что раньше жило в браузере, — выбранный период «Финансов» и «Аналитики»,
   скрытая лента «Первые шаги», открытые «Финансы» и показанные одноразовые подсказки. Строки glow.cabinet_prefs
   закрыты той же политикой кабинета, что и остальные данные; кабинет берётся только из сессии. */

export const PREF = {
  financesPeriod: "period:finances",
  analyticsPeriod: "period:analytics",
  stepsHidden: "steps-hidden",
  financesSeen: "finances-seen",
} as const;
const HINT = "hint:";
export const hintKey = (id: string) => HINT + id;

/** Ключ, который можно записать с экрана: известные настройки и подсказки с коротким именем. */
export function allowedPref(key: string) {
  return (Object.values(PREF) as string[]).includes(key) || /^hint:[a-z0-9-]{1,40}$/.test(key);
}

/** Период в адресе: только известные параметры и короткие значения — то же правило, что у ссылки периода. */
export function cleanPeriodQuery(value: string) {
  const saved = new URLSearchParams(value), clean = new URLSearchParams();
  for (const key of ["p", "from", "to", "cmp", "cfrom", "cto", "step", "cum", "m"]) {
    const item = saved.get(key);
    if (item && /^[\w-]{1,12}$/.test(item)) clean.set(key, item);
  }
  return clean.toString();
}

export async function readPrefs(sql: TransactionSql) {
  const rows = await sql<{ key: string; value: string }[]>`select key, value from glow.cabinet_prefs`;
  return parsePreferences(rows);
}

export function parsePreferences(rows: {key:string; value:string}[]) {
  const map = new Map(rows.map(row => [row.key, row.value]));
  return {
    get: (key: string) => map.get(key) ?? null,
    hints: rows.filter(row => row.key.startsWith(HINT)).map(row => row.key.slice(HINT.length)),
  };
}

export async function writePref(sql: TransactionSql, key: string, value: string) {
  await sql`insert into glow.cabinet_prefs (key, value) values (${key}, ${value})
    on conflict (cabinet_id, key) do update set value = excluded.value, updated_at = now()
    where glow.cabinet_prefs.value is distinct from excluded.value`;
}
