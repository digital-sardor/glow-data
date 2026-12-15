"use client";

import { useActionState } from "react";
import { Notice } from "../../components/ui";
import { changeTier } from "./actions";
import type { Tier } from "./data";
import "./profile.css";
import { TierSwitch as KitTierSwitch } from "../../components/ui/tier";

export function TierSwitch({ tier, editable = true }: { tier: Tier; editable?: boolean }) {
  const [error, submit, pending] = useActionState(changeTier, "");
  if (!editable) return <p>{tier === "pro" ? "Pro" : "Базовая"}</p>;
  return <form action={submit} className="stack-sm" aria-label="Версия кабинета" aria-busy={pending}>
    <KitTierSwitch key={tier} submit compact defaultValue={tier} disabled={pending} about={{
      basic: { line: "Записи, клиенты, препараты и деньги кабинета." },
      pro: { line: "План дня, возврат клиентов, прибыль и аналитика услуг." },
    }} />
    {error && <Notice error>{error}</Notice>}
  </form>;
}
