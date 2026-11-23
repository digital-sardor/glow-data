"use server";

import { can } from "../../lib/features";
import { InputError, mutate, type FormState } from "../../lib/practice";
import { notices } from "./notification-data";

export async function markSeen(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("notifications", sql))) throw new InputError("Уведомления недоступны.");
    const keys = data.getAll("notice");
    if (keys.length > 25 || !keys.length || keys.some((k) => typeof k !== "string" || k.length > 200))
      throw new InputError("Обновите список уведомлений.");
    const requested = new Set(keys);
    const allowed = (await notices(sql)).filter((n) => n.unread && requested.has(n.key)).map((n) => n.key);
    if (allowed.length)
      await sql`insert into glow.dayplan_reads(event_key) select unnest(${allowed}::text[]) on conflict do nothing`;
    return "/cabinet#day-notifications";
  });
}
