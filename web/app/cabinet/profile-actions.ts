"use server";

import { applyWelcomeSet } from "../../features/services/starters";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { inCabinet } from "../../lib/session";
import { readProfile, saveProfileRow } from "../../lib/profile";

export type ProfileResult = { error: string; saved?: number };

/** Правка имени и названия кабинета из меню профиля. Кабинет — только из сессии. */
export async function saveProfile(_: ProfileResult, data: FormData): Promise<ProfileResult> {
  const input = readProfile(data);
  if (typeof input === "string") return { error: input };
  const done = await inCabinet(async sql => { await saveProfileRow(sql, input); return true; });
  if (!done) redirect("/login");
  revalidatePath("/cabinet", "layout");
  return { error: "", saved: Date.now() };
}

/** Шаг «Как вас зовут» после регистрации: сохранить и открыть «Сегодня» с лентой первых шагов. */
export async function welcome(_: ProfileResult, data: FormData): Promise<ProfileResult> {
  const input = readProfile(data);
  if (typeof input === "string") return { error: input };
  const done = await inCabinet(async sql => {
    await saveProfileRow(sql, input);
    await applyWelcomeSet(sql, data);
    return true;
  });
  if (!done) redirect("/login");
  redirect("/cabinet");
}
