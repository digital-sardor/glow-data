"use client";

import { useState } from "react";
import { DateInput, Field, Input } from "../../components/ui";
import { tiers, money, day, subscriptionEnd, type Billing, type Tier } from "./model";

export function RenewalFields({ tier: initial, paidUntil, amount, date, tariffs, promotions }: {
  tier: Tier; paidUntil: string | null; amount: number | null; date: string; tariffs: Billing["tariffs"]; promotions: Billing["promotions"];
}) {
  const [tier, setTier] = useState(initial);
  const [mode, setMode] = useState("");
  const [promo, setPromo] = useState("");
  const [discount, setDiscount] = useState("");
  const [manualEnd, setManualEnd] = useState("");
  const tariff = tariffs.find(row => row.tier === tier);
  const price = mode === "annual" ? tariff?.annual_price_sum : tariff?.price_sum;
  const code = promo.trim().toUpperCase();
  const coupon = code && promotions.find(p => p.code === code && p.enabled && p.valid_until >= date);
  const percent = coupon ? coupon.discount : Number(discount) || 0;
  const invalidCode = Boolean(mode && code && !coupon);
  // Сервер пересчитывает цену и повторно проверяет срок промокода при сохранении.
  const suggested = mode
    ? price == null || invalidCode ? null : Math.round(price * (100 - percent) / 100)
    : tier === initial ? amount : tariff?.price_sum;
  const start = paidUntil && paidUntil > date ? paidUntil : date;
  const duration = mode === "annual" ? 12 : tariff?.period_months;
  const end = mode && duration ? subscriptionEnd(date, paidUntil, duration) : manualEnd;
  function selectMode(value: string) {
    setManualEnd("");
    setMode(value); setPromo(""); setDiscount("");
  }
  return <>
    <label className="field">
      <span>Версия</span>
      <select name="tier" value={tier} onChange={event => {
        setTier(event.target.value as Tier);
        selectMode("");
      }}>
        {Object.entries(tiers).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select>
    </label>
    <label className="field">
      <span>Период продления</span>
      <select name={mode ? "apply_terms" : undefined} value={mode} onChange={event => selectMode(event.target.value)}>
        <option value="">Задать дату вручную</option>
        <option value="standard" disabled={tariff?.price_sum == null}>Стандартный тариф</option>
        <option value="annual" disabled={tariff?.annual_price_sum == null}>Годовой тариф</option>
      </select>
    </label>
    {mode ? <>
      <Input name="promo_code" label="Промокод" maxLength={32} value={promo} disabled={!!discount}
        onChange={event => setPromo(event.target.value)} aria-invalid={invalidCode || undefined}
        pattern={invalidCode ? "(?!)" : undefined}
        hint={invalidCode ? "Проверьте код и срок его действия." : coupon ? `Скидка ${coupon.discount} %` : undefined} />
      <Input name="discount_pct" label="Разовая скидка, %" type="number" min={1} max={99}
        disabled={!!code} value={discount} onChange={event => setDiscount(event.target.value)} hint="Если промокода нет." />
    </> :
      <Field label="Оплачено до" hint={start !== date ? `Уже оплачено до ${day(start)}` : undefined}>
        <DateInput name="paid_until" min={start} value={manualEnd} onChange={event=>setManualEnd(event.target.value)} required />
      </Field>}
    <Input key={tier + mode + (suggested ?? "")} label="Сумма, сум" name="amount_sum" inputMode="numeric"
      pattern={mode && suggested != null ? String(suggested) : "[0-9]+"} defaultValue={suggested ?? undefined}
      title={mode && suggested != null ? `По тарифу с учётом скидки нужно ${money(suggested)}` : undefined} required />
    <div role="status" className="renewal-preview">
      <span>{end && end >= start ? <>Доступ до <b>{day(end)}</b></> : <>Укажите дату не раньше {day(start)}</>}</span>
      {mode && suggested != null && <span>К оплате <b>{money(suggested)}</b></span>}
      {mode && <small>Период начинается {day(start)}{start !== date ? " · оставшиеся дни сохраняются" : ""}</small>}
    </div>
  </>;
}
