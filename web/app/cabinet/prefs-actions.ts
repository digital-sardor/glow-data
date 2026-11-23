"use server";

import { revalidatePath } from "next/cache";
import { inCabinet } from "../../lib/session";
import { allowedPref, cleanPeriodQuery, PREF, writePref } from "../../lib/prefs";

/** Запомнить настройку в кабинете (D-043). Кабинет — только из сессии; ключи — из короткого списка. */
export async function savePref(key: string, value: string, refresh = false) {
  if (typeof key !== "string" || typeof value !== "string" || !allowedPref(key)) return false;
  const clean = key === PREF.financesPeriod || key === PREF.analyticsPeriod ? cleanPeriodQuery(value)
    : value === "1" || value === "0" ? value : null;
  if (clean === null) return false;
  const done = await inCabinet(async sql => { await writePref(sql, key, clean); return true; });
  if (done && refresh) revalidatePath("/cabinet", "layout");
  return Boolean(done);
}
