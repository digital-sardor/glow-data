"use server";

import { revalidatePath } from "next/cache";
import { can } from "../../lib/features";
import { identifier } from "../../lib/practice";
import { inCabinet } from "../../lib/session";
import { changeArchive, undoArchive } from "./archive-data";
import { feedbackLimit, writeFeedback } from "./feedback-data";

const unavailable = { error: "Действие недоступно. Проверьте вход в кабинет." };

export async function saveArchive(id: string, state: "archive" | "restore") {
  if (typeof id !== "string" || !identifier(id) || (state !== "archive" && state !== "restore")) return unavailable;
  const result = await inCabinet(async sql => {
    if (!await can("growthTools", sql)) return unavailable;
    await sql`select glow.lock_cabinet()`;
    return await changeArchive(sql, id, state) ?? { error: "Состояние клиента уже изменилось. Обновите страницу." };
  });
  if (result && "archived" in result) revalidatePath("/cabinet", "layout");
  return result ?? unavailable;
}

export async function cancelArchive(id: string, token: string) {
  if (typeof id !== "string" || typeof token !== "string" || !identifier(id) || !identifier(token)) return unavailable;
  const result = await inCabinet(async sql => {
    if (!await can("growthTools", sql)) return unavailable;
    await sql`select glow.lock_cabinet()`;
    return await undoArchive(sql, id, token) ?? { error: "Пять секунд уже прошли или состояние клиента изменилось." };
  });
  if (result && "archived" in result) revalidatePath("/cabinet", "layout");
  return result ?? unavailable;
}

export async function saveFeedback(key: string, text: string) {
  if (typeof key !== "string" || !identifier(key) ||
    typeof text !== "string" || !text.trim() || text.length > feedbackLimit) {
    return { error: "Напишите сообщение до 2 000 символов." };
  }
  return await inCabinet(async sql => {
    if (!await can("growthTools", sql)) return unavailable;
    await writeFeedback(sql, key, text.trim());
    return { saved: true as const };
  }) ?? unavailable;
}
