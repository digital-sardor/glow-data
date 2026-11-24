"use client";

import Link from "next/link";

export default function AppError() {
  return <main className="auth"><div className="auth-card">
    <div className="auth-brand"><span className="brand-mark" aria-hidden="true">GD</span>Glow Data</div>
    <h1>Что-то пошло не так</h1>
    <p className="muted">Обновите страницу и попробуйте снова.</p>
    <button type="button" className="btn btn-primary btn-lg btn-block" onClick={() => window.location.reload()}>Обновить</button>
    <Link className="btn btn-block" href="/cabinet">Открыть кабинет</Link>
  </div></main>;
}
