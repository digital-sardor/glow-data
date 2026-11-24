import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ADMIN_SKETCHES } from "./registry";
import "../screens/screens.css";

export const metadata: Metadata = { title: "Эскизы панели сервиса" };
export const dynamic = "force-dynamic";

export default function AdminSketchIndex() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <main className="sketch-index">
    <h1>Панель владельца сервиса · эскизы</h1>
    <p className="small muted">Живые образцы разделов `/admin` из деталей кита. Данные вымышленные: 37 кабинетов косметологов, сегодня 24 ноября. Смотреть на 375 и 1440, тёмная тема — ссылкой рядом.</p>
    <ol>{ADMIN_SKETCHES.map(spec => <li key={spec.key}>
      <span><Link href={`/ui-kit/admin/${spec.key}`}>{spec.title}</Link></span>
      <Link className="small" href={`/ui-kit/admin/${spec.key}?theme=dark`}>Тёмная</Link>
    </li>)}</ol>
  </main>;
}
