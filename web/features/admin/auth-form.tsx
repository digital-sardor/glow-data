"use client";
import { useActionState, useEffect, useState } from "react";
import { Notice } from "../../components/ui";
import { russianValidity } from "../../components/ui/validity";
import { ownerLogin, ownerSetup } from "./auth-actions";

export function OwnerAuthForm({ setup = false }: { setup?: boolean }) {
  const [message, action, pending] = useActionState(setup ? ownerSetup : ownerLogin, "");
  const [token, setToken] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  useEffect(() => {
    if (setup && window.location.hash) {
      setToken(window.location.hash.slice(1));
      window.history.replaceState(null, "", window.location.pathname);
    }
  }, [setup]);
  return <main className="auth"><div className="auth-card">
    <div className="auth-brand"><span className="brand-mark" aria-hidden="true">GD</span>Glow Data</div>
    <div className="stack-sm"><h1>{setup ? "Задать пароль владельца" : "Вход владельца"}</h1>
      <p className="small muted">{setup ? "Этот пароль будет открывать панель управления сервисом." : "Управление кабинетами, продажами и подписками."}</p></div>
    <form action={action} className="stack" aria-busy={pending} {...russianValidity}>
      {setup ? <input type="hidden" name="token" value={token} /> : <div className="field">
        <label htmlFor="owner-email">Почта владельца</label><input id="owner-email" type="email" name="email"
          value={email} onChange={e => setEmail(e.target.value)} maxLength={254} autoComplete="username" required /></div>}
      <div className="field"><label htmlFor="owner-password">{setup ? "Новый пароль" : "Пароль"}</label>
        <input id="owner-password" type="password" name="password" value={password} onChange={event => setPassword(event.target.value)} minLength={12} maxLength={128}
          autoComplete={setup ? "new-password" : "current-password"} required />
        {setup && <p className="field-hint">От 12 до 128 символов.</p>}</div>
      <div className="field"><label htmlFor="owner-code">Код аутентификатора</label>
        <input id="owner-code" name="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code"
          aria-describedby="owner-code-hint" />
        <p className="field-hint" id="owner-code-hint">Заполните, если включали второй шаг.</p>
      </div>
      {message && <Notice error>{message}</Notice>}
      <button className="btn btn-primary btn-lg btn-block" disabled={pending}>{setup ? "Сохранить пароль и войти" : "Войти"}</button>
    </form></div></main>;
}
