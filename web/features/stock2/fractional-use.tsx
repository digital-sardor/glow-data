"use client";

import { useId } from "react";
import { Icon } from "../../components/ui";
import "../../components/ui/v9.css";
import "./stock2.css";
import { draftMilli, formatQty, unitOf } from "./quantity";

type Batch = { id: string; name: string; series: string; quantity: string; unit: string; productId?: string; expiry?: string };
const chips = Array.from({ length: 10 }, (_, i) => (i + 1) * 100);

/** Управляемое поле: тот же черновик приёма хранит и ручной ввод, и выбор чипа. */
export function FractionalUse({ batch, batches, quantity, onChange, norm }: {
  batch: Batch; batches: Batch[]; quantity: string; onChange: (value: string) => void; norm?: number;
}) {
  const id = useId();
  const first = batches.find(item => batch.productId ? item.productId === batch.productId : item.name === batch.name);
  const limit = Math.round(Number(batch.quantity) * 1000);
  const milli = draftMilli(quantity) ?? 0;
  const outsideRange = quantity.trim() !== "" && (!milli || milli > limit);
  const showFirst = first && batches.some(item => item.id !== first.id && item.name === batch.name);
  const set = (value: number) => onChange(formatQty(value).replace(/\s/g, ""));
  return <div className="qty stock2-qty">
    <div className="qty-head"><label htmlFor={id} className="qty-label">Количество из партии</label>
      {norm !== undefined && <span className="qty-norm">Норма {formatQty(norm, batch.unit)}</span>}</div>
    <div className="qty-main">
      <button type="button" className="qty-step" aria-label="Меньше" disabled={milli <= 1} onClick={() => set(Math.max(1, milli - 100))}><Icon name="minus" /></button>
      <span className="qty-value"><input id={id} name="quantity" inputMode="decimal" autoComplete="off" required
        aria-invalid={outsideRange || undefined} aria-describedby={outsideRange ? id + "-range" : undefined}
        value={quantity} onChange={event => onChange(event.target.value.replace(".", ","))} />
        <span className="qty-unit">{quantity && milli ? unitOf(milli / 1000, batch.unit) : batch.unit}</span></span>
      <button type="button" className="qty-step" aria-label="Больше" disabled={milli >= limit} onClick={() => set(Math.min(limit, milli + 100))}><Icon name="plus" /></button>
    </div>
    {outsideRange && <p className="field-hint field-warn" id={id + "-range"} role="status">
      Введите от 0,001 до {formatQty(limit, batch.unit)}.
    </p>}
    <div className="qty-chips" role="group" aria-label="Быстрый выбор расхода">
      {chips.map(chip => <button type="button" key={chip} className="chip" aria-pressed={milli === chip} disabled={chip > limit} onClick={() => set(chip)}>{(chip / 1000).toFixed(1).replace(".", ",")}</button>)}
    </div>
    {showFirst && <p className="qty-note">Сначала берите партию {first.series}: у неё ближайший срок годности.</p>}
  </div>;
}
