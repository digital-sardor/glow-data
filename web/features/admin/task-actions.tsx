"use client";

import { useTransition } from "react";
import { useState } from "react";
import { Button } from "../../components/ui";
import { saveAdmin } from "./actions";
import type { Overview } from "./model";

export function TaskActions({ task }: { task: Overview["todo"][number] }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  function update(done: boolean) {
    start(async () => {
      const form = new FormData();
      form.set("id", task.id);
      form.set("kind", task.kind);
      form.set("source_day", task.source_day);
      form.set("done", String(done));
      try {
        const result = await saveAdmin("task", form);
        setError(result.error ?? "");
      } catch {
        setError("Связь прервалась. Повторите действие.");
      }
    });
  }

  return <>
    <Button size="sm" variant="ghost" disabled={pending} onClick={() => update(true)}>Готово</Button>
    {task.day && task.day <= new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Tashkent" }) &&
      <Button size="sm" variant="ghost" disabled={pending} onClick={() => update(false)}>Завтра</Button>}
    {error && <span role="alert">{error}</span>}
  </>;
}
