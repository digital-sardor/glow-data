import { loadSlot } from "../../features/tier/outlet";
import { redirect } from "next/navigation";
import { inCabinet } from "../../lib/session";
import { profileOf } from "../../lib/profile";
import { WelcomeForm } from "./welcome-form";

/* Первый запуск, шаг 2 из главы книги «Первый запуск»: «Как вас зовут» — два поля, больше ничего. */
export default async function WelcomePage() {
  const state = await inCabinet(async sql => ({ profile: await profileOf(sql) }));
  if (!state) redirect("/login");
  if (state.profile) redirect("/cabinet");
  return <WelcomeForm>{await loadSlot({ name: "welcome", context: {} })}</WelcomeForm>;
}
