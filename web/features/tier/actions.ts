"use server";

import { revalidatePath } from "next/cache";
import { cabinet, mutate, InputError, type FormState } from "../../lib/practice";
import { can } from "../../lib/features";
import { readCabinetPolicy } from "../../lib/admin-cabinet";
import { writeFeedback } from "../growth/feedback-data";
import { pendingRequest } from "./requests";

export async function changeTier(_: string, data: FormData) {
  const value = data.get("tier");
  if (value !== "basic" && value !== "pro") return "Выберите версию кабинета.";
  const allowed = await cabinet(async sql => {
    const [row] = await sql<{ allowed: boolean }[]>`select glow.panel_self_tier(${value}) as allowed`;
    return row.allowed;
  });
  if (!allowed) return "Версию меняет владелец Glow Data.";
  revalidatePath("/cabinet", "layout");
  return "";
}

export async function requestSubscription(_: FormState, data: FormData) {
  const tier = data.get("tier");
  if (tier !== "basic" && tier !== "pro") return { error: "Выберите тариф." };
  // mutate держит блокировку кабинета до конца транзакции, в том числе для двух вкладок.
  return mutate(async sql => {
    const policy = await readCabinetPolicy(sql);
    if (!policy.plans || policy.blocked || !await can("growthTools", sql))
      throw new InputError("Заявки сейчас недоступны. Обновите страницу.");
    if (!await pendingRequest(sql))
      await writeFeedback(sql, crypto.randomUUID(), "Подписка Glow Data · подключение или продление · " + (tier === "pro" ? "Pro" : "Базовая"));
    return "/cabinet/pro";
  });
}
