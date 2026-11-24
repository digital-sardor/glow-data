"use client";
import { useRef, useState, type ReactNode, type FormEvent } from "react";
import { Button, Notice } from "../../components/ui";
import { saveAdmin } from "./actions";
import type { AdminOperation } from "./data";

export function AdminForm({
  op,
  label,
  confirmation,
  children,
  danger,
  create,
  onSaved,
  phoneSave,
}: {
  op: AdminOperation;
  label: string;
  confirmation?: string;
  children?: ReactNode;
  danger?: boolean;
  create?: boolean;
  onSaved?: () => void;
  phoneSave?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ error?: string; ok?: boolean }>({});
  const locked = useRef(false),
    request = useRef("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    const form = event.currentTarget;
    if (confirmation && !window.confirm(confirmation)) return;
    const data = new FormData(form);
    if (create) {
      request.current ||= crypto.randomUUID();
      data.set("id", request.current);
    }
    locked.current = true;
    setBusy(true);
    setResult({});
    try {
      const response = await saveAdmin(op, data);
      setResult(response);
      if (response.ok) {
        request.current = "";
        if (create) form.reset();
        onSaved?.();
      }
    } catch {
      setResult({ error: "Связь прервалась. Повторите сохранение." });
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }
  const submitButton = <div>
    <Button type="submit" variant={danger ? "danger" : undefined} disabled={busy}>
      {busy ? "Сохраняем…" : phoneSave ? <><span className="adm-desktop">{label}</span><span className="adm-mobile">Сохранить</span></> : label}
    </Button>
  </div>;
  const feedback = <>
    {result.error && <Notice error>{result.error}</Notice>}
    {result.ok && <Notice tone="good">Сохранено</Notice>}
  </>;
  return (
    <form
      method="post"
      className="stack-sm admin-form"
      aria-label={label}
      onSubmit={submit}
      onChange={() => setResult({})}
    >
      {children}
      {phoneSave ? <div className="adm-save-dock">{submitButton}{feedback}</div> : <>{submitButton}{feedback}</>}
    </form>
  );
}
