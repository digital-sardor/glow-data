import { readCabinetPolicy } from "../../lib/admin-cabinet";
import { dateText } from "../../lib/dates";
import { loadSlot } from "../../features/tier/outlet";
import { redirect } from "next/navigation";
import { inCabinet } from "../../lib/session";
import { profileOf } from "../../lib/profile";
import { WelcomeForm } from "./welcome-form";

/* Первый запуск, шаг 2 из главы книги «Первый запуск»: «Как вас зовут» — два поля, больше ничего. */
export default async function WelcomePage() {
  const state = await inCabinet(async sql => ({ profile: await profileOf(sql), policy: await readCabinetPolicy(sql) }));
  if (!state) redirect("/login");
  if (state.profile) redirect("/cabinet");
  const { subscription: term, tier } = state.policy;
  const trial = term?.status === "trial" && term.until && term.days !== null && term.days >= 0
    ? `Пробный доступ · ${tier === "pro" ? "Pro" : "Базовая"} до ${dateText(term.until)} включительно` : null;
  return <WelcomeForm trial={trial}>{await loadSlot({ name: "welcome", context: {} })}</WelcomeForm>;
}
