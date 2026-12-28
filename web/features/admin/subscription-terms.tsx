"use client";

import { useState } from "react";
import { DateInput, Field, Input } from "../../components/ui";
import { states, tiers, type Cabinet, type Tier } from "./model";

type Status = keyof typeof states;
type Terms = Pick<Cabinet, "assigned_tier" | "status" | "paid_until" | "trial_until" | "agreed_price_sum" | "blocked">;

export function SubscriptionTerms({current, grant, date, downgrade}: {
  current: Terms; grant: boolean; date: string; downgrade: boolean;
}) {
  const {assigned_tier: assigned, agreed_price_sum: price} = current;
  const [tier, setTier] = useState<Tier>(grant ? "pro" : assigned);
  const [status, setStatus] = useState<Status>(current.status === "none" ? "trial" :
    grant && current.status !== "trial" ? "active" : current.status);
  const [trial, setTrial] = useState(current.trial_until ?? "");
  const [paid, setPaid] = useState(current.paid_until ?? "");
  const granting = grant && tier === "pro";
  const end = status === "trial" ? trial : paid;
  const dated = status === "trial" || status === "active";
  const expired = status === "cancelled" ? (paid || trial) < date :
    downgrade && (status === "overdue" || end < date);
  const effective = expired ? "basic" : tier;
  const [prices, setPrices] = useState<Record<string, string>>({[assigned]: String(price ?? "")});
  return <>
    <Field label="Версия">
      <select name="tier" value={tier} onChange={e => setTier(e.target.value as Tier)}>
        {Object.entries(tiers).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </Field>
    <Field label="Статус подписки">
      <select name="status" value={status} onChange={e=>setStatus(e.target.value as Status)}>
        {Object.entries(states).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
      </select>
    </Field>
    <Field label="Пробный до">
      <DateInput name="trial_until" value={trial} required={status==="trial"}
        min={granting && status==="trial" ? date : undefined} onChange={e=>setTrial(e.target.value)} />
    </Field>
    <Field label="Оплачено до">
      <DateInput name="paid_until" value={paid} required={status==="active"}
        min={granting && status==="active" ? date : undefined} onChange={e=>setPaid(e.target.value)} />
    </Field>
    {granting && <input type="hidden" name="grant_access" value="pro" />}
    <p className="field-hint" role="status">
      {current.blocked ? "Вход в кабинет закрыт." :
        granting && (!dated || end < date) ? "Для Pro укажите действующий пробный или оплаченный период." :
        dated && !end ? "Укажите дату окончания периода." : `После сохранения доступна версия ${tiers[effective]}.`}
    </p>
    <input type="hidden" name="price_tier" value={tier} />
    <Input name="agreed_price_sum" label="Индивидуальная цена за период"
      hint={tier === assigned ? "Оставьте пустым, чтобы применять цену тарифа." : "Для новой версии действуют её цена и период. Если договорились о другой цене, укажите её здесь."}
      inputMode="numeric" pattern="[0-9]+" value={prices[tier] ?? ""}
      onChange={e => setPrices({...prices, [tier]: e.target.value})} />
  </>;
}
