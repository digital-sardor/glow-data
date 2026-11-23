"use client";

import { useRef, useState, useTransition } from "react";
import { Button, Field, Notice } from "../../components/ui";
import { feedbackLimit } from "./feedback-data";
import { saveFeedback } from "./tools-actions";

export function FeedbackForm() {
  const [text, setText] = useState("");
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  const [pending, run] = useTransition();
  const key = useRef<string | null>(null);

  function submit() {
    const id = key.current ??= crypto.randomUUID();
    setError("");
    setSaved(false);
    run(async () => {
      try {
        const result = await saveFeedback(id, text);
        if ("error" in result) { setError(result.error); return; }
        setText("");
        setSaved(true);
        key.current = null;
      } catch {
        setError("Не удалось подтвердить сохранение. Нажмите «Сохранить сообщение» ещё раз.");
      }
    });
  }

  return <form className="stack" onSubmit={event => { event.preventDefault(); submit(); }}>
    <Field label="Сообщение" hint="До 2 000 символов. Опишите, что хотели сделать и что получилось.">
      <textarea name="message" rows={6} value={text} maxLength={feedbackLimit} required disabled={pending}
        onChange={event => { setText(event.target.value); setSaved(false); setError(""); key.current = null; }} />
    </Field>
    {saved && <Notice tone="good">Сообщение сохранено в кабинете.</Notice>}
    {error && <Notice error>{error}</Notice>}
    <div><Button type="submit" variant="primary" disabled={pending || !text.trim()}>
      {pending ? "Сохраняем…" : "Сохранить сообщение"}
    </Button></div>
  </form>;
}
