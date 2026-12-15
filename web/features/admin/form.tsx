"use client";
import { Fragment, useRef, useState, type ReactNode, type FormEvent } from "react";
import { Button, Notice } from "../../components/ui";
import { russianValidity } from "../../components/ui/validity";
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
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ error?: string; ok?: boolean }>({});
  const locked = useRef(false),
    request = useRef("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current) return;
    if (navigator.onLine === false) {
      setResult({ error: "Нет связи. Данные остались в форме. После подключения нажмите кнопку ещё раз." });
      return;
    }
    const form = event.currentTarget;
    const data = new FormData(form);
    if (confirmation) {
      const payment = op === "payment" || op === "payment_renew";
      const cabinet = form.querySelector<HTMLSelectElement>('select[name="cabinet_id"]')?.selectedOptions[0]?.text
        ?? form.querySelector("[data-payment-cabinet]")?.textContent;
      const amount = Number(data.get("amount_sum"));
      const summary = payment && cabinet && Number.isSafeInteger(amount)
        ? `${cabinet}\n${amount.toLocaleString("ru-RU")} сум\n\n` : "";
      if (!window.confirm(summary + confirmation)) return;
    }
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
        if (create) setVersion(value => value + 1);
        onSaved?.();
      }
    } catch {
      setResult({ error: "Нет подтверждения от сервера. Перед повтором проверьте, сохранились ли изменения." });
    } finally {
      setBusy(false);
      locked.current = false;
    }
  }
  if (result.ok && (op === "payment" || op === "payment_renew")) return (
    <form className="stack-sm admin-form" aria-label={label} onSubmit={e => e.preventDefault()}>
      <Notice tone="good">Сохранено</Notice>
      <div><Button type="button" variant="ghost" onClick={() => setResult({})}>Внести ещё одну оплату</Button></div>
    </form>
  );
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
      {...russianValidity}
      onSubmit={submit}
      aria-busy={busy} inert={busy || undefined}
      onChange={() => setResult({})}
    >
      <Fragment key={version}>{children}</Fragment>
      {phoneSave ? <div className="adm-save-dock">{submitButton}{feedback}</div> : <>{submitButton}{feedback}</>}
    </form>
  );
}
