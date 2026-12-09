import Link from "next/link";
import { Icon } from "../../components/ui";

/* 404 внутри панели сервиса ведёт обратно в панель, а не в кабинет косметолога (A-100, персона P2). */
export default function NotFound() {
  return <main className="auth">
    <div className="auth-card">
      <div className="auth-brand"><span className="brand-mark" aria-hidden="true">GD</span>Панель сервиса</div>
      <h1>Такой страницы в панели нет</h1>
      <p className="muted">Возможно, кабинет или счёт удалены из выборки, или ссылка устарела.</p>
      <Link className="btn btn-primary btn-block" href="/admin"><Icon name="today" />К обзору</Link>
    </div>
  </main>;
}
