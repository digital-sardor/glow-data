"use client";

import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import type { FormState } from "../../lib/practice";
import { Button, Notice } from ".";

export function MutationForm({ children, submit, save, disabled = false }: {
  children: ReactNode;
  submit: string;
  save: (state: FormState, data: FormData) => Promise<FormState>;
  disabled?: boolean;
}) {
  const [state, action, pending] = useActionState(save, { error: "" });

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || disabled) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  return <form className="ui-stack" action={action} onSubmit={submitForm} aria-busy={pending}>
    {children}
    {state.error && <Notice error>{state.error}</Notice>}
    <div><Button type="submit" disabled={pending || disabled}>{pending ? "Сохраняем…" : submit}</Button></div>
  </form>;
}
