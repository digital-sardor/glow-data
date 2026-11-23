"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { can } from "../../lib/features";
import { cabinet, mutate, InputError, type FormState } from "../../lib/practice";
import { calendarDigest } from "./calendar";

export type SubscriptionState = { path: string; error: string };

export async function createSubscription(_: SubscriptionState, __: FormData): Promise<SubscriptionState> {
  const token = randomBytes(32).toString("hex");
  const allowed = await cabinet(async sql => {
    await sql`select glow.lock_cabinet()`;
    if (!await can("calendar", sql)) return false;
    await sql`delete from glow.schedule_calendar_tokens`;
    await sql`insert into glow.schedule_calendar_tokens (digest) values (${calendarDigest(token)})`;
    return true;
  });
  if (!allowed) return { path: "", error: "Подписка сейчас недоступна." };
  revalidatePath("/cabinet/settings");
  return { path: `/api/schedule/${token}.ics`, error: "" };
}

export async function revokeSubscription(_: FormState, __: FormData) {
  return mutate(async sql => {
    if (!await can("calendar", sql)) throw new InputError("Подписка сейчас недоступна.");
    await sql`delete from glow.schedule_calendar_tokens`;
    return "/cabinet/settings#schedule-calendar";
  });
}
