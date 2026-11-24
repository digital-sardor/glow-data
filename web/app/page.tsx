import Link from "next/link";
import { redirect } from "next/navigation";
import { hadSession } from "../lib/session";

export default async function Home() {
  // The cabinet verifies the session. The home page can load without a database.
  if (await hadSession()) redirect("/cabinet");
  return <main className="auth"><div className="auth-card">
    <div className="auth-brand"><span className="brand-mark" aria-hidden="true">GD</span>Glow Data</div>
    <h1>Glow Data</h1>
    <p className="muted">Кабинет косметолога: клиенты, фото до и после, закрытие приёма, препараты и деньги.</p>
    <Link className="btn btn-primary btn-lg btn-block" href="/cabinet">Открыть кабинет</Link>
    <Link className="btn btn-block" href="/register">Создать кабинет</Link>
  </div></main>;
}
