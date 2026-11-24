import { inAdmin } from "../../lib/admin-session";
import { ownerLogout } from "../../features/admin/auth-actions";

export default async function AdminPage() {
  const email = await inAdmin(async (_sql, owner) => owner);
  return <main className="auth"><section className="auth-card">
    <h1>Панель владельца</h1><p>{email}</p>
    <form action={ownerLogout}><button className="btn btn-secondary">Выйти</button></form>
  </section></main>;
}
