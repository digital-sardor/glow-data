"use client";

import { useRef, useState, useTransition } from "react";
import { Button, Field, Notice, Tag } from "../../components/ui";
import { contactText } from "./contact-file";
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

  const input = useRef<HTMLTextAreaElement>(null);
  const invalid = rows.filter(row => row.status === "invalid");
  const duplicates = rows.length - ready - invalid.length;
  const reviewed = rows.length > 0;

  function changeLine(line: number) {
    const field = input.current;
    if (!field) return;
    const lines = field.value.split("\n");
    const start = lines.slice(0, line - 1).reduce((sum, part) => sum + part.length + 1, 0);
    field.focus();
    field.setSelectionRange(start, start + (lines[line - 1]?.length ?? 0));
  }

  async function loadFile(field: HTMLInputElement) {
    const file=field.files?.[0];
    field.value="";
    if(!file)return;
    if(file.size>256000){setError("Файл слишком большой. Выберите до 100 строк в CSV или TXT.");return;}
    try{
      const content=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      const next=contactText(content);
      if(next.length>importTextLimit)throw new Error("Список слишком длинный.");
      if(!input.current || input.current.value.trim())return;
      setText(next); setRows([]); setError(""); setSaved(null);
    }catch(e){setError(e instanceof TypeError ? "Сохраните файл в кодировке UTF-8." : e instanceof Error ? e.message : "Файл не прочитан.");}
  }

  function submit() {
    if (busy || !text.trim() || (reviewed && !ready)) return;
    setError("");
    setSaved(null);
    run(async () => {
      try {
        if (ready) {
          const result = await saveImport(text);
          if ("error" in result) { setError(result.error); return; }
          setSaved(result.added);
          // Оставляем строки с ошибками для исправления, без уже принятых клиентов.
          const lines = text.split("\n");
          setText(invalid.map(row => lines[row.line - 1]).join("\n"));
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
    {!text.trim() && <div className="growth-file">
      <label className="btn"><input type="file" accept=".csv,.tsv,.txt" disabled={busy}
        onChange={event=>void loadFile(event.currentTarget)} />Выбрать файл</label>
      <p className="field-hint">CSV, TSV или TXT · до 100 строк. Столбцы «Имя» и «Телефон». Используйте только учебные контакты.</p>
    </div>}
    <Field label="Список клиентов" hint="Каждый клиент с новой строки. Между именем и телефоном поставьте пробел или запятую. До 100 строк.">
      <textarea ref={input} name="contacts" rows={6} maxLength={importTextLimit} value={text} disabled={busy} required
        onChange={event => { setText(event.target.value); setRows([]); setError(""); setSaved(null); }} />
    </Field>
    {rows.length > 0 && <section className="stack" aria-label="Предпросмотр списка">
      <div role="status" className="growth-import-summary">
        <strong>{ready ? `Можно добавить: ${ready} из ${rows.length}` : invalid.length ? "Проверьте список" : "Все телефоны уже есть в кабинете"}</strong>
        {(duplicates > 0 || invalid.length > 0) && <span>
          {[duplicates > 0 && `Повторов: ${duplicates}`, invalid.length > 0 && `С ошибками: ${invalid.length}`].filter(Boolean).join(" · ")}
          {ready > 0 && ". Эти строки пропустим."}
        </span>}
      </div>
      <ol className="list growth-import-rows">
        {rows.map(row => <li key={row.line} className="lrow growth-import-row">
          <span className="lrow-main"><b>{row.name}</b><small className="lrow-sub">{[row.phone, row.status === "invalid" ? row.reason : null].filter(Boolean).join(" · ")}</small></span>
          {row.status === "duplicate" && <Tag tone="warn">Дубль</Tag>}
          {row.status === "invalid" && <button type="button" className="btn btn-sm btn-quiet"
            aria-label={`Исправить строку ${row.line}`} disabled={busy} onClick={() => changeLine(row.line)}>Строка {row.line}</button>}
        </li>)}
      </ol>
    </section>}
    {error && <Notice error>{error}</Notice>}
    {saved !== null && <Notice tone="good">{saved ? `Добавлено клиентов: ${saved}` : "Эти телефоны уже есть в кабинете."}</Notice>}
    {saved !== null && text && <p className="small muted">В поле остались строки с ошибками. Исправьте их и проверьте список ещё раз.</p>}
    {reviewed && !ready
      ? <div><Button type="button" disabled={busy} onClick={() => changeLine((invalid[0] ?? rows[0]).line)}>Исправить список</Button></div>
      : <div><Button type="submit" variant="primary" disabled={busy || !text.trim()}>
      {busy ? "Обрабатываем…" : ready ? `Добавить клиентов: ${ready}` : "Предпросмотр"}
    </Button></div>}
  </form>;
}
