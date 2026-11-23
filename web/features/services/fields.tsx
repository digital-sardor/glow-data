"use client";

import { useState } from "react";
import { Button, Field, Select } from "../../components/ui";
import { QtyInput } from "../../components/ui/quantity";
import type { Passport } from "./index";
import { useVisitEditor, type VisitPreset } from "./visit-context";
export function NormInput({ products, item }: {
  products: { id: string; name: string; unit: string }[]; item?: Passport;
}) {
  const [id, select] = useState(item?.product_id ?? "");
  return <><Field label="Препарат"><Select name="product" value={id} onChange={e => select(e.target.value)}>
    <option value="">Без препарата</option>{products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</Select></Field>
    {id && <QtyInput key={id} name="norm" label="Норма на процедуру" unit={products.find(p => p.id===id)?.unit ?? ""}
      defaultValue={id===item?.product_id ? item.norm_milli ?? 0 : 0} />}</>;
}
export function RepeatButton({ preset, missing }: { preset: VisitPreset; missing: boolean }) {
  const editor = useVisitEditor();
  if (!editor) return null;
  return <div className="form-group"><Button type="button" icon="refresh" onClick={() => editor.apply(preset)}>Повторить прошлый приём</Button>
    <p className="field-hint">{preset.service}{missing ? " · подходящей партии нет, выберите препарат вручную" : ""}. Оплата и скидка вводятся для этого визита.</p></div>;
}
export function WindowButton({ service, range }: { service: string; range: { from: string; to: string } }) {
  const editor = useVisitEditor();
  if (!editor || editor.service !== service) return null;
  const date = (s: string) => new Intl.DateTimeFormat("ru-RU", { day:"numeric", month:"short", year:"numeric", timeZone:"UTC" }).format(new Date(s+"T00:00:00Z"));
  return <div className="form-group"><Button type="button" icon="today" onClick={() => editor.apply({ range })}>Предложить следующий визит</Button>
    <p className="field-hint">По циклу услуги · {date(range.from)} — {date(range.to)}</p></div>;
}
