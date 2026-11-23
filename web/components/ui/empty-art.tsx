import type { ReactNode } from "react";
import "./v9.css";

/* UI kit v9 · линейные рисунки пустых состояний. Сетка 120×80, линия 1.6 — как у пиктограмм (icons.ts).
   Цвет линий — ink-3, одна деталь акцентом, мягкая заливка surface-2. Рисуются один раз при появлении (520 мс), без повторов. */

export type EmptyArtName = "day" | "clients" | "stock" | "chart" | "message" | "money" | "calendar";

const art: Record<EmptyArtName, ReactNode> = {
  day: <>
    <rect className="ea-fill" x="30" y="14" width="60" height="54" rx="10" />
    <path d="M30 30h60M44 9v10M76 9v10" />
    <path className="ea-dash" d="M42 44h36M42 55h22" />
    <circle className="ea-accent" cx="84" cy="60" r="11" />
    <path className="ea-accent" d="M84 54.5V60l3.5 2.5" />
  </>,
  clients: <>
    <circle className="ea-fill" cx="48" cy="32" r="12" />
    <path className="ea-fill" d="M26 66c2-11 11-18 22-18s20 7 22 18" />
    <circle cx="74" cy="36" r="9" />
    <path d="M64 66c1.5-8 6.5-12.5 13-12.5S88.5 58 90 66" />
    <path className="ea-accent" d="M94 22v12M88 28h12" />
  </>,
  stock: <>
    <rect className="ea-fill" x="24" y="40" width="44" height="28" rx="6" />
    <path d="M24 50h44M40 40v10M52 40v10" />
    <path d="M80 26h12M82 26v8l-4 6v22a4 4 0 0 0 4 4h8a4 4 0 0 0 4-4V40l-4-6v-8" />
    <path className="ea-accent" d="M78 50h16" />
  </>,
  chart: <>
    <path d="M24 14v52h76" />
    <path className="ea-dash" d="M30 56c10 0 12-12 22-12s12 8 22 8 12-20 22-24" />
    <circle className="ea-accent" cx="96" cy="28" r="4" />
  </>,
  message: <>
    <path className="ea-fill" d="M26 22a8 8 0 0 1 8-8h40a8 8 0 0 1 8 8v22a8 8 0 0 1-8 8H48l-12 10V52h-2a8 8 0 0 1-8-8z" />
    <path className="ea-dash" d="M38 28h32M38 38h20" />
    <path className="ea-accent" d="M86 46l14-8-5 22-5-8-8-2z M90 52l5-14" />
  </>,
  money: <>
    <rect className="ea-fill" x="22" y="26" width="58" height="34" rx="7" />
    <circle cx="51" cy="43" r="7" />
    <path d="M30 34h4M68 52h4" />
    <ellipse className="ea-accent" cx="90" cy="58" rx="10" ry="4" />
    <path className="ea-accent" d="M80 58v-8c0-2.2 4.5-4 10-4s10 1.8 10 4v8" />
  </>,
  calendar: <>
    <rect className="ea-fill" x="22" y="16" width="76" height="52" rx="10" />
    <path d="M22 30h76" />
    <path className="ea-dash" d="M34 42h8M50 42h8M66 42h8M34 54h8M50 54h8" />
    <rect className="ea-accent" x="64" y="49" width="12" height="10" rx="3" />
  </>,
};

export function EmptyArt({ name }: { name: EmptyArtName }) {
  return <svg className="empty-art" viewBox="0 0 120 80" aria-hidden="true" focusable="false">{art[name]}</svg>;
}
