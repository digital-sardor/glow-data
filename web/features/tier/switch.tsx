"use client";

import { useActionState } from "react";
import { Notice } from "../../components/ui";
import { changeTier } from "./actions";
import type { Tier } from "./data";
import { TierSwitch as KitTierSwitch } from "../../components/ui/tier";

export function TierSwitch({ tier }: { tier: Tier }) {
  const [error, submit, pending] = useActionState(changeTier, "");
  return <form action={submit} className="stack-sm" aria-label="Версия кабинета" aria-busy={pending}>
    <KitTierSwitch key={tier} submit defaultValue={tier} disabled={pending} />
    {error && <Notice error>{error}</Notice>}
  </form>;
}
