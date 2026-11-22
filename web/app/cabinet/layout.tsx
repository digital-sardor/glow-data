import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "../../components/ui";
import { CabinetNav } from "../../components/ui/shell";
import { Reveal } from "../../components/ui/reveal";
import { inCabinet } from "../../lib/session";
import { logout } from "../auth-actions";

export default async function CabinetLayout({ children }: { children: ReactNode }) {
  const account = await inCabinet(async (_sql, current) => current);
  if (!account) redirect("/login");
  return <div className="app">
    <CabinetNav logout={<form action={logout} className="nav-logout"><Button type="submit" variant="ghost" icon="logout">Выйти</Button></form>} />
    <main className="app-main">{children}</main>
    <Reveal />
  </div>;
}
