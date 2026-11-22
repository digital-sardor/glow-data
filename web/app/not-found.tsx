import Link from "next/link";
import { Icon } from "../components/ui";

export default function NotFound() {
  return <main className="auth">
    <div className="auth-card">
      <div className="auth-brand"><span className="brand-mark" aria-hidden="true">GD</span>Glow Data</div>
      <h1>Страница не найдена</h1>
      <p className="muted">Возможно, ссылка устарела. Откройте кабинет или войдите заново.</p>
      <Link className="btn btn-primary btn-block" href="/cabinet"><Icon name="today" />Открыть кабинет</Link>
    </div>
  </main>;
}
