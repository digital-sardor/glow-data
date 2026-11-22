"use client";

import Link from "next/link";
import { useActionState } from "react";
import { login, register } from "./auth-actions";

export function AuthForm({ creating = false }: { creating?: boolean }) {
  const [state, action, pending] = useActionState(creating ? register : login, { error: "" });
  return <main>
    <h1>{creating ? "Создать кабинет" : "Вход в Glow Data"}</h1>
    {creating && <p>Для теста используйте вымышленную почту и новый пароль.</p>}
    <form action={action}>
      <p><label>Почта<br /><input type="email" name="email" autoComplete="username" maxLength={254} required /></label></p>
      <p><label>Пароль<br /><input type="password" name="password"
        autoComplete={creating ? "new-password" : "current-password"} minLength={12} maxLength={128}
        aria-describedby={creating ? "password-hint" : undefined} required /></label></p>
      {creating && <p id="password-hint">От 12 до 128 символов.</p>}
      {state.error && <p role="alert">{state.error}</p>}
      <button disabled={pending}>{creating ? "Создать кабинет" : "Войти"}</button>
    </form>
    <p><Link href={creating ? "/login" : "/register"}>{creating ? "Уже есть кабинет? Войти" : "Создать кабинет"}</Link></p>
  </main>;
}
