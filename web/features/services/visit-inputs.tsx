"use client";

import { Field } from "../../components/ui";
import { useVisitEditor } from "./visit-context";

export function DiscountField() {
  const editor = useVisitEditor();
  if (!editor || !(Number(editor.discount) > 0)) return null;
  return (
    <div className="service-visit-field">
      <Field label="Причина скидки">
        <input name="discountReason" value={editor.discountReason} onChange={e=>editor.setDiscountReason(e.target.value)} maxLength={240} required />
      </Field>
    </div>
  );
}
