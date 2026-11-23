"use client";

import { useActionState, type ReactNode } from "react";
import { Notice } from "../../components/ui";
import { welcome } from "../cabinet/profile-actions";
import { russianValidity } from "../../components/ui/validity";

export function WelcomeForm({ children }: { children: ReactNode }) {
  const [state, action, pending] = useActionState(welcome, { error: "" });
  return <main className="auth">
    <div className="auth-card">
      <div className="auth-brand"><span className="brand-mark" aria-hidden="true">GD</span>Glow Data</div>
      <div className="stack-sm">
        <h1>Как вас зовут?</h1>
        <p className="small muted">Кабинет создан. Имя будет в меню профиля. Название кабинета — по желанию, его можно поменять позже.</p>
      </div>
      <form action={action} className="stack" aria-busy={pending} {...russianValidity}>
        <div className="field">
          <label htmlFor="owner_name">Ваше имя</label>
          <input id="owner_name" name="owner_name" autoComplete="name" maxLength={60} required autoFocus placeholder="Например, Ойдин Рашидова" />
        </div>
        <div className="field">
          <label htmlFor="cabinet_title">Название кабинета</label>
          <input id="cabinet_title" name="cabinet_title" autoComplete="organization" maxLength={60} aria-describedby="cabinet-hint" placeholder="Например, Кабинет на Чиланзаре" />
          <p className="field-hint" id="cabinet-hint">Можно оставить пустым.</p>
        </div>
        {children}
        {state.error && <Notice error>{state.error}</Notice>}
        <button className="btn btn-primary btn-lg btn-block" disabled={pending} aria-busy={pending || undefined}>
          {pending && <span className="spinner" aria-hidden="true" />}Открыть кабинет
        </button>
      </form>
    </div>
  </main>;
}
