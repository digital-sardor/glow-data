import "server-only";
import { inAdmin } from "../../lib/admin-session";

export type AdminReport = "overview" | "cabinets" | "cabinet" | "sales" | "payments" | "messages" | "product" | "system" | "journal" | "filters" | "lead" | "security";
export type AdminOperation = "tariff" | "subscription" | "payment" | "payment_renew" | "reverse_payment" | "block" | "cabinet_note" |
  "lead" | "invitation" | "news" | "inbox" | "flag" | "settings" | "filter" | "remove_filter" |
  "goal" | "grant_pro" | "task" | "touch" | "bulk_tag" | "bulk_trial" | "lead_import" | "expense" | "promotion" |
  "idea" | "ops_observation" | "owner_profile" | "sessions_end";
type Value = string | number | boolean | null | Value[] | { [key: string]: Value };

export function readAdmin<T>(section: AdminReport, cabinetId: string | null = null) {
  return inAdmin(async sql => {
    const [row] = await sql`select admin.report(${section},${cabinetId}) as result`;
    return row.result as T;
  });
}

export function changeAdmin(operation: AdminOperation, values: Record<string, Value>) {
  return inAdmin(async sql => {
    const [row] = await sql`select admin.change(${operation},${sql.json(values)}) as id`;
    return row.id as string | null;
  });
}
