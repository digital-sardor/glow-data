"use server";

import { revalidatePath } from "next/cache";
import { cabinet } from "../../lib/practice";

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
