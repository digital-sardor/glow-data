"use server";

import { revalidatePath } from "next/cache";
import { cabinet } from "../../lib/practice";
import { writePref } from "../../lib/prefs";
import { tierKey } from "./data";

export async function changeTier(_: string, data: FormData) {
  const value = data.get("tier");
  if (value !== "basic" && value !== "pro") return "Выберите версию кабинета.";
  await cabinet(async sql => {
    await writePref(sql, tierKey, value);
    return true;
  });
  revalidatePath("/cabinet", "layout");
  return "";
}
