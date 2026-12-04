"use client";

import { fullNumber } from "../../lib/money-format";

import { useState } from "react";
import { Button, Field, Icon, Select } from "../../components/ui";
import { draftMilli, formatQty } from "../stock2/quantity";
import { QtyInput } from "../../components/ui/quantity";
import type { PassportChoice } from "./presets";
import type { Passport } from "./index";
import { useVisitEditor, type VisitPreset } from "./visit-context";
export function NormInput({
  products,
  item,
}: {
  products: { id: string; name: string; unit: string }[];
  item?: Passport;
}) {
  const [id, select] = useState(item?.product_id ?? "");
  return (
    <>
      <Field label="Препарат">
        <Select name="product" value={id} onChange={(e) => select(e.target.value)}>
          <option value="">Без препарата</option>
          {products.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </Select>
      </Field>
      {id && (
        <QtyInput
          key={id}
          name="norm"
          label="Норма на процедуру"
          unit={products.find((p) => p.id === id)?.unit ?? ""}
          defaultValue={id === item?.product_id ? (item.norm_milli ?? 0) : 0}
        />
      )}
    </>
  );
}
export function RepeatButton({ preset, missing }: { preset: VisitPreset; missing: boolean }) {
  const editor = useVisitEditor();
  if (!editor) return null;
  return (
    <div className="form-group service-visit-field">
      <Button type="button" icon="refresh" onClick={() => editor.apply(preset)}>
        Повторить прошлый приём
      </Button>
      <p className="field-hint">
        {preset.service}
        {missing ? " · подходящей партии нет, выберите препарат вручную" : ""}. Оплата и скидка вводятся для этого
        визита.
      </p>
    </div>
  );
}
export function WindowButton({ service, range }: { service: string; range: { from: string; to: string } }) {
  const editor = useVisitEditor();
  if (!editor || editor.service !== service) return null;
  const date = (s: string) =>
    new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
      new Date(s + "T00:00:00Z"),
    );
  return (
    <div className="form-group service-visit-field">
      <Button type="button" icon="today" onClick={() => editor.apply({ range })}>
        Предложить следующий визит
      </Button>
      <p className="field-hint">
        По циклу услуги · {date(range.from)} — {date(range.to)}
      </p>
    </div>
  );
}

export function PassportPicker({
  items,
  productsByBatch,
}: {
  items: PassportChoice[];
  productsByBatch: Record<string, string>;
}) {
  const editor = useVisitEditor();
  if (!editor || !items.length) return null;
  const choice = items.find((c) => c.preset.service === editor.service);
  const delta =
    choice?.norm && productsByBatch[editor.batch] === choice.product
      ? (draftMilli(editor.quantity) ?? 0) - choice.norm
      : 0;
  return (
    <div className="form-group service-visit-field">
      {/* Выбор из паспорта — начало группы «Что сделали» (круг 8, K): ниже форма показывает только цену и правку. */}
      <h3>Что сделали</h3>
      <div className="passport-choices" role="group" aria-label="Быстрый выбор услуги">
        {[...(choice ? [choice] : []), ...items.filter(item => item !== choice)].slice(0, 3).map(item =>
          <button type="button" key={item.preset.service} className="passport-choice" aria-pressed={item === choice}
            onClick={() => editor.apply(item.preset)}>
            <Icon name="sparkle" weight="duotone" />
            <span><b>{item.preset.service}</b>{item.preset.price && <small>{fullNumber(Number(item.preset.price))} сум</small>}</span>
          </button>)}
      </div>
      <Field label="Выбрать услугу из паспорта">
        <Select
          value={choice?.preset.service ?? ""}
          onChange={(e) => {
            const next = items.find((c) => c.preset.service === e.target.value);
            if (next) editor.apply(next.preset);
          }}
        >
          <option value="" disabled>
            Выберите услугу
          </option>
          {items.map((c) => (
            <option key={c.preset.service} value={c.preset.service}>
              {c.preset.service}
            </option>
          ))}
        </Select>
      </Field>
      {choice?.product && !choice.preset.batch && !editor.batch && (
        <p className="field-hint field-warn">
          Для нормы из паспорта нет подходящей партии. Проверьте препарат и расход.
        </p>
      )}
      {delta > 0 && (
        <p className="field-hint field-warn" role="status">
          Больше нормы на {formatQty(delta, choice?.unit ?? undefined)}.
        </p>
      )}
      {choice?.from && choice.to && (
        <WindowButton service={editor.service} range={{ from: choice.from, to: choice.to }} />
      )}
    </div>
  );
}
