import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SKETCHES } from "./registry";
import "./screens.css";

export const metadata: Metadata = { title: "Эскизы v9" };
export const dynamic = "force-dynamic";

export default function SketchIndex() {
  if (process.env.NODE_ENV !== "development") notFound();
  return <main className="sketch-index">
    <h1>Эскизы экранов v9</h1>
    <p className="small muted">Живые образцы новых экранов из компонентов кита. Числа — из демо-кабинета (docs/demo-data). Смотреть на 375 и 1440, тёмная тема — ссылкой рядом.</p>
    <ol>{SKETCHES.map(spec => <li key={spec.key}>
      <span><Link href={`/ui-kit/screens/${spec.key}`}>{spec.title}</Link><span className="muted">поток {spec.owner}</span></span>
      <Link className="small" href={`/ui-kit/screens/${spec.key}?theme=dark`}>Тёмная</Link>
    </li>)}</ol>
  </main>;
}
