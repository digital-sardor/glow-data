"use client";

import styles from "./auth-form.module.css";

import Link, { useLinkStatus } from "next/link";

function EntryLink({creating}:{creating:boolean}){
  const {pending}=useLinkStatus();
  return <span aria-live="polite">{pending?"Открываем…":creating?"Уже есть кабинет? Войти":"Создать кабинет"}</span>;
}
import { useActionState, useState } from "react";
import { Icon, Notice } from "../components/ui";
import { login, register } from "./auth-actions";
import { russianValidity } from "../components/ui/validity";

export function AuthForm({ creating = false, expired = false, invite = "" }: { creating?: boolean; expired?: boolean; invite?: string }) {
  const [state, action, pending] = useActionState(creating ? register : login, { error: "" });
  const [visible, setVisible] = useState(false);
  // Почта управляется состоянием: после ошибки входа React сбрасывает форму, а почту вводить заново не нужно.
  const [email, setEmail] = useState("");
  return <main className="auth">
    <div className="auth-card">
      <div className="auth-brand"><span className="brand-mark" aria-hidden="true">GD</span>Glow Data</div>
      <div className="stack-sm">
        <h1>{creating ? "Создать кабинет" : "Вход в Glow Data"}</h1>
        <p className="small muted">{creating ? "Почта и пароль — больше ничего не нужно. Кабинет откроется сразу." : "Клиенты, фото до и после, приёмы, препараты и деньги — в одном кабинете."}</p>
      </div>
      <form action={action} className="stack" aria-busy={pending} {...russianValidity}>
        {creating && invite && <input type="hidden" name="invite" value={invite} />}
        <div className="field">
          <label htmlFor="email">Почта</label>
          <input id="email" type="email" name="email" autoComplete="username" maxLength={254} required inputMode="email"
            value={email} onChange={event => setEmail(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Пароль</label>
          <div className={styles.passwordField}>
            <input id="password" type={visible ? "text" : "password"} name="password"
              autoComplete={creating ? "new-password" : "current-password"} minLength={12} maxLength={128}
              aria-describedby={creating ? "password-hint" : undefined} required />
            <button type="button" className="password-eye" onClick={() => setVisible(!visible)}
              aria-label={visible ? "Скрыть пароль" : "Показать пароль"} aria-pressed={visible}><Icon name={visible ? "eye-off" : "eye"} /></button>
          </div>
          {creating && <p className="field-hint" id="password-hint">От 12 до 128 символов.</p>}
        </div>
        {expired && !state.error && <Notice>Вы вышли из кабинета: сессия закончилась. Войдите снова.</Notice>}
        {state.error && <Notice error>{state.error}</Notice>}
        <button className="btn btn-primary btn-lg btn-block" disabled={pending} aria-busy={pending || undefined}>
          {pending && <span className="spinner" aria-hidden="true" />}{creating ? "Создать кабинет" : "Войти"}
        </button>
      </form>
      <p className="auth-foot"><Link prefetch={true} href={creating ? "/login" : "/register"}><EntryLink creating={creating}/></Link></p>
    </div>
  </main>;
}
