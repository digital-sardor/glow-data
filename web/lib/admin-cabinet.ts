import { cache } from "react";
import type { TransactionSql } from "postgres";
import { cabinet } from "./practice";
import type { FeatureKey } from "./features";

type Tier = "basic" | "pro";
export type Plan = { price: string | null; months: number };
export type CabinetPolicy = {
  plans?: Record<Tier, Plan>;
  subscription?: (Plan & {
    tier: Tier; status: "active" | "trial" | "cancelled" | "overdue";
    until: string | null; days: number | null; downgrade: boolean;
  }) | null;
  tier: Tier;
  self_tier: boolean;
  blocked: boolean;
  announcement: string;
  service_name: string;
  owner_contact: string;
  flags: Partial<Record<FeatureKey, { enabled?: boolean; tier?: Tier }>>;
};

// A transaction is scoped to exactly one cabinet. Share its in-flight read only while that
// transaction exists; never cache a policy by cabinet id across requests.
const policies = new WeakMap<TransactionSql, Promise<CabinetPolicy>>();
export function readCabinetPolicy(sql: TransactionSql): Promise<CabinetPolicy> {
  let pending = policies.get(sql);
  if (!pending) {
    pending = sql<{ policy: CabinetPolicy }[]>`select glow.panel_policy() as policy`.then(([row]) => row.policy);
    policies.set(sql, pending);
  }
  return pending;
}
export const currentCabinetPolicy = cache(() => cabinet(readCabinetPolicy));
