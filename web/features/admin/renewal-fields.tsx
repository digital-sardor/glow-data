"use client";

import { useState } from "react";
import { DateInput, Field, Input } from "../../components/ui";
import { tiers, type Billing, type Tier } from "./model";

export function RenewalFields({ tier: initial, amount, date, tariffs }: {
  tier: Tier; amount: number | null; date: string; tariffs: Billing["tariffs"];
}) {
  const [tier, setTier] = useState(initial);
  const [mode, setMode] = useState("");
  const tariff = tariffs.find(row => row.tier === tier);
  return <>
    <label className="field">
      <span>Версия</span>
      <select name="tier" value={tier} onChange={event => setTier(event.target.value as Tier)}>
        {Object.entries(tiers).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <label className="field">
      <span>Период продления</span>
      <select name={mode ? "apply_terms" : undefined} value={mode} onChange={event => setMode(event.target.value)}>
        <option value="">Задать дату вручную</option>
        <option value="standard" disabled={tariff?.price_sum == null}>Стандартный тариф</option>
        <option value="annual" disabled={tariff?.annual_price_sum == null}>Годовой тариф</option>
      </select>
    </label>
    {mode ? <>
      <Input name="promo_code" label="Промокод" maxLength={32} />
      <Input name="discount_pct" label="Разовая скидка, %" type="number" min={1} max={99} hint="Если промокода нет." />
    </> :
      <Field label="Оплачено до"><DateInput name="paid_until" min={date} required /></Field>}
    <Input key={tier + mode} label="Сумма, сум" name="amount_sum" inputMode="numeric" pattern="[0-9]+"
      defaultValue={(mode === "annual" ? tariff?.annual_price_sum : mode ? tariff?.price_sum : amount) ?? undefined}
      hint={mode ? "При скидке или промокоде укажите фактически полученную сумму." : undefined} required />
  </>;
}
