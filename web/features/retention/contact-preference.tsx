"use client";

import { MutationForm } from "../../components/ui/mutation-form";
import { changeContact } from "./actions";

export function ContactPreference({ clientId, choice }: { clientId: string; choice: "snooze" | "mute" | "resume" }) {
  const label = { snooze: "Напомнить через неделю", mute: "Не беспокоить", resume: "Возобновить напоминания" }[choice];
  return <MutationForm save={changeContact} submit={label} done="Настройка сохранена">
    <input type="hidden" name="clientId" value={clientId} />
    <input type="hidden" name="choice" value={choice} />
  </MutationForm>;
}
