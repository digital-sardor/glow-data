import { redirect } from "next/navigation";
import { inCabinet } from "../../lib/session";
import { logout } from "../auth-actions";

export default async function CabinetPage() {
  const cabinet = await inCabinet(async (sql, account) => ({
    email: account.email,
    clients: await sql<{ id: string; name: string }[]>`select id, name from glow.clients order by name, id`,
  }));
  if (!cabinet) redirect("/login");
  return <main>
    <h1>Мой кабинет</h1>
    <p>{cabinet.email}</p>
    <h2>Клиенты</h2>
    {cabinet.clients.length === 0 ? <p>Клиентов пока нет.</p> :
      <ul>{cabinet.clients.map(client => <li key={client.id}>{client.name}</li>)}</ul>}
    <form action={logout}><button>Выйти</button></form>
  </main>;
}
