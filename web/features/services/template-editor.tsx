"use client";

import { useState } from "react";
import { Button, Field, Input, Row, Select } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { saveTemplate } from "./template-actions";
import type { ProtocolField, TimerStep } from "./template-types";

type RowData = {
  key: string;
  label: string;
  kind: ProtocolField["kind"];
  required: boolean;
  minutes: number | "";
};
export function TemplateEditor({
  service,
  mode,
  fields,
  timers,
}: {
  service: string;
  mode: "protocols" | "timers";
  fields: ProtocolField[];
  timers: TimerStep[];
}) {
  const protocol = mode === "protocols";
  const [rows, setRows] = useState<RowData[]>(() =>
    (protocol ? fields : timers).map((r, i) => ({
      key: String(i),
      label: r.label,
      kind: "kind" in r ? r.kind : "text",
      required: "required" in r && r.required,
      minutes: "minutes" in r ? r.minutes : "",
    })),
  );
  const patch = (k: string, v: Partial<RowData>) =>
    setRows((old) => old.map((r) => (r.key === k ? { ...r, ...v } : r)));
  return (
    <MutationForm
      save={saveTemplate}
      submit={protocol ? "Сохранить поля" : "Сохранить таймеры"}
      done="Настройки сохранены"
    >
      <input type="hidden" name="id" value={service} />
      <input type="hidden" name="mode" value={mode} />
      {rows.map((r, i) => (
        <fieldset className="form-group service-template-row" key={r.key}>
          <legend>
            {protocol ? "Поле" : "Этап"} {i + 1}
          </legend>
          <Row>
            <Input
              label={protocol ? "Название поля" : "Название этапа"}
              name="label"
              maxLength={80}
              required
              value={r.label}
              onChange={(e) => patch(r.key, { label: e.target.value })}
            />
            {protocol ? (
              <Field label="Тип ответа">
                <Select
                  name={"kind" + i}
                  value={r.kind}
                  onChange={(e) => patch(r.key, { kind: e.target.value as RowData["kind"] })}
                >
                  <option value="text">Текст</option>
                  <option value="number">Число</option>
                  <option value="choice">Да или нет</option>
                </Select>
              </Field>
            ) : (
              <Input
                label="Минут на этап"
                type="number"
                name={"minutes" + i}
                min={1}
                max={720}
                value={r.minutes}
                required
                onChange={(e) => patch(r.key, { minutes: e.target.value === "" ? "" : Number(e.target.value) })}
              />
            )}
          </Row>
          {protocol && (
            <label className="check-row">
              <input
                type="checkbox"
                name={"required" + i}
                checked={r.required}
                onChange={(e) => patch(r.key, { required: e.target.checked })}
              />
              Обязательный ответ
            </label>
          )}
          <Button
            type="button"
            variant="quiet"
            icon="close"
            aria-label={`Удалить ${protocol ? "поле" : "этап"} ${i + 1}`}
            onClick={() => setRows((old) => old.filter((row) => row.key !== r.key))}
          >
            Удалить
          </Button>
        </fieldset>
      ))}
      {rows.length < (protocol ? 16 : 12) && (
        <Button
          type="button"
          icon="plus"
          onClick={() =>
            setRows((old) => [
              ...old,
              { key: crypto.randomUUID(), label: "", kind: "text", required: false, minutes: "" },
            ])
          }
        >
          {protocol ? "Добавить поле" : "Добавить этап"}
        </Button>
      )}
    </MutationForm>
  );
}
