import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import "../../components/ui/base.css";
import { Button, Row, Stack } from "../../components/ui";
import { inCabinet } from "../../lib/session";
import { logout } from "../auth-actions";

export default async function CabinetLayout({ children }: { children: ReactNode }) {
  const account = await inCabinet(async (_sql, current) => current);
  if (!account) redirect("/login");
  return <div className="cabinet-shell"><Stack>
    <header><Row>
      <nav aria-label="Кабинет"><Row>
        <Link href="/cabinet">Сегодня</Link>
        <Link href="/cabinet/clients">Клиенты</Link>
        <Link href="/cabinet/stock">Препараты</Link>
        <Link href="/cabinet/finances">Финансы</Link>
      </Row></nav>
      <form action={logout}><Button type="submit">Выйти</Button></form>
    </Row></header>
    <main>{children}</main>
  </Stack></div>;
}
