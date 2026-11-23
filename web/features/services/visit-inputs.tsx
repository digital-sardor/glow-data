"use client";

import { Field } from "../../components/ui";
import { useVisitEditor } from "./visit-context";

export function DiscountField() {
  const editor=useVisitEditor();
  if (!editor || !(Number(editor.discount)>0)) return null;
  return <Field label="Причина скидки"><input name="discountReason" maxLength={240} required /></Field>;
}
export function UsageHint({rows}:{rows:{service:string;batch:string;norm:number;unit:string}[]}) {
  const editor=useVisitEditor();
  const row=editor && rows.find(r=>r.batch===editor.batch && r.service===editor.service);
  if (!row || !editor) return null;
  const delta=Math.round(Number(editor.quantity.replace(",","."))*1000)-row.norm;
  return delta>0 && <p className="field-hint field-warn" role="status">Больше нормы на {(delta/1000).toLocaleString("ru-RU")} {row.unit}.</p>;
}
