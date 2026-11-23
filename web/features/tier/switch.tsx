"use client";

import { useActionState } from "react";
import { Notice } from "../../components/ui";
import { changeTier } from "./actions";
import type { Tier } from "./data";
import "./tier.css";

export function TierSwitch({ tier }: { tier: Tier }) {
  const [error, submit, pending] = useActionState(changeTier, "");
  return <form action={submit} className="stack-sm" aria-label="Версия кабинета" aria-busy={pending}>
    <div className="seg tier-switch" role="group" aria-label="Выбор версии">
      {(["basic", "pro"] as const).map(value =>
        <button key={value} type="submit" name="tier" value={value} disabled={pending} aria-pressed={tier === value}>
          {value === "basic" ? "Базовая" : "Pro"}
        </button>)}
    </div>
    {error && <Notice error>{error}</Notice>}
  </form>;
}
