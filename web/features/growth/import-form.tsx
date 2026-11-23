"use client";

import { useState, useTransition } from "react";
import { Button, Field, Notice, Tag } from "../../components/ui";
import { importTextLimit } from "./import-data";
import { reviewImport, saveImport } from "./start-actions";

type Review = Extract<Awaited<ReturnType<typeof reviewImport>>, { rows: unknown }>["rows"];

export function ImportForm() {
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Review>([]);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState<number | null>(null);
  const [busy, run] = useTransition();
  const ready = rows.filter(row => row.status === "ready").length;

  function submit() {
    setError("");
    setSaved(null);
    run(async () => {
      try {
        if (ready) {
          const result = await saveImport(text);
          if ("error" in result) { setError(result.error); return; }
          setSaved(result.added);
          setText("");
          setRows([]);
        } else {
          const result = await reviewImport(text);
          if ("error" in result) { setError(result.error); return; }
          setRows(result.rows);
        }
      } catch {
        setError("Не удалось обработать список. Попробуйте ещё раз.");
      }
    });
  }

  return <form className="stack" onSubmit={event => { event.preventDefault(); submit(); }}>
    <Field label="Список клиентов" hint="Каждый клиент с новой строки. Между именем и телефоном поставьте пробел или запятую. До 100 строк.">
      <textarea name="contacts" rows={6} maxLength={importTextLimit} value={text} disabled={busy} required
        onChange={event => { setText(event.target.value); setRows([]); setError(""); setSaved(null); }} />
    </Field>
    {rows.length > 0 && <section className="stack" aria-label="Предпросмотр списка">
      <p className="small muted" role="status">Можно добавить: {ready} из {rows.length}</p>
      <ol className="list growth-import-rows">
        {rows.map(row => <li key={row.line} className="lrow growth-import-row">
          <span className="lrow-main"><b>{row.name}</b><small className="lrow-sub">{[row.phone, row.status === "invalid" ? row.reason : null].filter(Boolean).join(" · ")}</small></span>
          {row.status === "duplicate" && <Tag tone="warn">Дубль</Tag>}
          {row.status === "invalid" && <Tag tone="bad">Строка {row.line}</Tag>}
        </li>)}
      </ol>
    </section>}
    {error && <Notice error>{error}</Notice>}
    {saved !== null && <Notice tone="good">{saved ? `Добавлено клиентов: ${saved}` : "Эти телефоны уже есть в кабинете."}</Notice>}
    <div><Button type="submit" variant="primary" disabled={busy || !text.trim()}>
      {busy ? "Обрабатываем…" : ready ? `Добавить клиентов: ${ready}` : "Предпросмотр"}
    </Button></div>
  </form>;
}
