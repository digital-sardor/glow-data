"use client";

export default function DatabaseError() {
  return <main className="auth"><div className="auth-card">
    <div className="auth-brand"><span className="brand-mark" aria-hidden="true">GD</span>Glow Data</div>
    <h1>Нет связи с базой</h1>
    <p className="small muted">Не удалось прочитать тестовую запись. Обновите страницу чуть позже.</p>
  </div></main>;
}
