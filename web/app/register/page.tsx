import Link from "next/link";
import { AuthForm } from "../auth-form";
import { db } from "../../lib/db";

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ invite?: string | string[] }> }) {
  const { invite } = await searchParams;
  if (typeof invite === "string" && invite) return <AuthForm creating invite={invite.slice(0, 64)} />;
  const [{ restricted }] = await db()<{ restricted: boolean }[]>`select glow.panel_invite_only() as restricted`;
  if (!restricted) return <AuthForm creating />;
  return <main className="auth"><div className="auth-card stack">
    <h1>Регистрация по приглашению</h1>
    <p className="small muted">Попросите владельца Glow Data прислать ссылку для создания кабинета.</p>
    <Link prefetch={false} className="btn btn-block" href="/login">Войти в кабинет</Link>
  </div></main>;
}
