"use client";

import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import type { FormState } from "../../lib/practice";
import { Icon, Notice, type IconName } from ".";
import { russianValidity } from "./validity";

export function MutationForm({ children, submit, save, disabled = false, variant = "secondary", icon, dock = false, block = false, before }: {
  children: ReactNode;
  submit: string;
  save: (state: FormState, data: FormData) => Promise<FormState>;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger";
  icon?: IconName;
  /** Кнопка закреплена внизу экрана (экраны-задачи на телефоне). */
  dock?: boolean;
  block?: boolean;
  /** Строка над кнопкой (итог, подсказка). */
  before?: ReactNode;
}) {
  const [state, action, pending] = useActionState(save, { error: "" });

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || disabled) return;
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  }

  const className = ["btn", variant !== "secondary" && `btn-${variant}`, (dock || block) && "btn-block", dock && "btn-lg"].filter(Boolean).join(" ");
  return <form className="ui-stack" action={action} onSubmit={submitForm} aria-busy={pending} {...russianValidity}>
    {children}
    <div className={dock ? "form-actions form-actions-dock" : "form-actions"}>
      {/* Ошибка стоит у кнопки: в закреплённой панели телефона её видно сразу, без прокрутки. */}
      {state.error && !pending && <Notice error>{state.error}</Notice>}
      {before}
      <button type="submit" className={className} disabled={pending || disabled} aria-busy={pending || undefined}>
        {pending ? <span className="spinner" aria-hidden="true" /> : icon && <Icon name={icon} />}
        {pending ? "Сохраняем…" : submit}
      </button>
    </div>
  </form>;
}
