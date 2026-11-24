"use client";
import { useState } from "react";
import { Field, Input } from "../../components/ui";
import { tiers, type Billing, type Tier } from "./model";
export function InvitationTerms({ tariffs }: { tariffs: Billing["tariffs"] }) {
  const [tier, setTier] = useState<Tier>("pro");
  return (
    <>
      <Field label="Версия по приглашению">
        <select name="tier" value={tier} onChange={(e) => setTier(e.target.value as Tier)}>
          {Object.entries(tiers).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Input
        key={tier}
        label="Пробный срок, дней"
        name="trial_days"
        type="number"
        min={0}
        max={180}
        required
        defaultValue={tariffs.find((t) => t.tier === tier)?.trial_days}
      />
    </>
  );
}
