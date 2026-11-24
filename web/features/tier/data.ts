import { cache } from "react";
import type { TransactionSql } from "postgres";
import { cabinet } from "../../lib/practice";

export type Tier = "basic" | "pro";
export const tierKey = "cabinet-tier";
export function tierFrom(value: unknown): Tier {
  return value === "basic" ? "basic" : "pro";
}

export const readTier = cache(async (sql: TransactionSql) => {
  const [row] = await sql<{ value: string }[]>`select value from glow.cabinet_prefs where key = ${tierKey}`;
  return tierFrom(row?.value);
});

export const currentTier = cache(() => cabinet(readTier));
