"use client";

import { useActionState, useEffect, useState } from "react";
import { Input, Notice } from "../../components/ui";
import { createSubscription, type SubscriptionState } from "./calendar-actions";

export function CalendarControl({ active }: { active: boolean }) {
  const initial: SubscriptionState = { path: "", error: "" };
  const [state, action, pending] = useActionState(createSubscription, initial);
  const [copyResult, setCopyResult] = useState<{ url: string; ok: boolean } | null>(null);
  const [origin, setOrigin] = useState("");
  useEffect(() => { setOrigin(window.location.origin); }, []);
  const url = origin && active && state.path ? new URL(state.path, origin).href : "";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopyResult({ url, ok: true });
    } catch {
      setCopyResult({ url, ok: false });
    }
  }

  return <div className="ui-stack">
    <form action={action}>
      <button type="submit" className="btn" disabled={pending}>
        {pending ? "Создаём ссылку…" : active ? "Заменить ссылку" : "Создать ссылку"}
      </button>
    </form>
    {state.error && <Notice error>{state.error}</Notice>}
    {url && <>
      <Input label="Личная ссылка на календарь" value={url} readOnly onFocus={event => event.target.select()} autoComplete="off" />
      <div><button type="button" className="btn" onClick={copy}>Скопировать ссылку</button></div>
      {copyResult?.url === url && <p className="small" role="status">{copyResult.ok ? "Ссылка скопирована." : "Выделите ссылку и скопируйте её вручную."}</p>}
    </>}
  </div>;
}
