"use client";

import { Field, Input, Select } from "../../components/ui";
import { ProcedureTimer } from "../../components/ui/timer";
import { useVisitEditor } from "./visit-context";
import type { Template } from "./template-types";

export function TemplateVisit({ items, mode }: { items: Template[]; mode: "protocols" | "timers" }) {
  const editor = useVisitEditor();
  const t = items.find((entry) => entry.name === editor?.service.trim());
  if (!t) return null;
  if (mode === "timers")
    return (
      t.timers.length > 0 && (
        <div className="form-group service-visit-field">
          <h3>Таймер процедуры</h3>
          <ProcedureTimer key={t.id} steps={t.timers} />
        </div>
      )
    );
  return (
    t.fields.length > 0 && (
      <div key={t.id + t.revision} className="form-group service-visit-field">
        <h3>Протокол процедуры</h3>
        <input type="hidden" name="protocolRevision" value={t.revision} />
        {t.fields.map((f, i) =>
          f.kind === "choice" ? (
            <Field key={i} label={f.label}>
              <Select name={"protocol" + i} required={f.required} defaultValue="">
                <option value="">Выберите ответ</option>
                <option value="Да">Да</option>
                <option value="Нет">Нет</option>
              </Select>
            </Field>
          ) : (
            <Input
              key={i}
              label={f.label}
              name={"protocol" + i}
              inputMode={f.kind === "number" ? "decimal" : "text"}
              required={f.required}
              maxLength={500}
            />
          ),
        )}
      </div>
    )
  );
}
