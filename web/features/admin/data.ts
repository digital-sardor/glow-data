import "server-only";
import { cache } from "react";
import { inAdmin } from "../../lib/admin-session";

export type AdminReport = "overview" | "cabinets" | "cabinet" | "sales" | "payments" | "messages" | "product" | "system" | "journal" | "filters" | "lead" | "security";
export type AdminOperation = "tariff" | "subscription" | "payment" | "payment_renew" | "reverse_payment" | "block" | "cabinet_note" |
  "lead" | "invitation" | "news" | "inbox" | "flag" | "settings" | "filter" | "remove_filter" |
  "goal" | "grant_pro" | "task" | "touch" | "bulk_tag" | "bulk_trial" | "lead_import" | "expense" | "promotion" |
  "idea" | "ops_observation" | "owner_profile" | "sessions_end";
type Value = string | number | boolean | null | Value[] | { [key: string]: Value };

export function changeAdmin(operation: AdminOperation, values: Record<string, Value>) {
  return inAdmin(async sql => {
    const [row] = await sql`select admin.change(${operation},${sql.json(values)}) as id`;
    return row.id as string | null;
  });
}

type DashboardData = {
  cabinet: import("./model").CabinetDetail | null;
  lead: import("./model").LeadDetail | null;
  filters: import("./model").SavedFilter[];
  system: import("./model").System;
  security: import("./model").OwnerSecurity;
  journal: import("./model").Journal[];
  overview: import("./model").Overview;
  payments: import("./model").Billing;
  sales: import("./model").Sales;
  cabinets: import("./model").Cabinet[];
  messages: import("./model").Inbox;
  product: import("./model").Product;
};


// The owner label shares the authenticated report read for this render only.
// Never cache a session, permissions or any report across requests.
const ownerLabel = cache((): { name?: string } => ({}));
export async function frameOwner() {
  return ownerLabel().name ?? inAdmin(async sql => {
    const [row] = await sql`select admin.owner_name() as name`;
    return row.name as string;
  });
}

export function reportsFor<const Keys extends readonly (keyof DashboardData)[]>(id: string | null, ...sections: Keys) {
  const owner = ownerLabel();
  return inAdmin(async sql => {
    const rows = await sql<{section:keyof DashboardData; result:unknown; owner:string}[]>`
      select name as section,
        admin.report(name, case when name in ('cabinet','lead') then ${id}::uuid end) as result,
        (select admin.owner_name()) as owner
      from unnest(${[...sections]}::text[]) as selected(name)`;
    owner.name = rows[0]?.owner;
    return Object.fromEntries(rows.map(row=>[row.section,row.result])) as Pick<DashboardData,Keys[number]>;
  });
}

export function readDashboard<const Keys extends readonly (keyof DashboardData)[]>(...sections:Keys) {
  return reportsFor(null,...sections);
}
