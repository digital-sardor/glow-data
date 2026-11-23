import Link from "next/link";
import type { ReactNode } from "react";
import { Icon, type IconName } from "../../../components/ui";
import "./screens.css";

/* Рамка эскиза: та же оболочка кабинета (.app, .app-main, .nav), что в приложении, но без входа и без данных сервера.
   Тема — параметром ?theme=dark. Ширину задаёт окно: 375 — телефон, 1440 — ноутбук. */

const sections: { key: string; label: string; icon: IconName }[] = [
  { key: "today", label: "Сегодня", icon: "today" },
  { key: "clients", label: "Клиенты", icon: "clients" },
  { key: "stock", label: "Препараты", icon: "stock" },
  { key: "finances", label: "Финансы", icon: "finance" },
  { key: "analytics", label: "Аналитика", icon: "bars" },
];

export function SketchFrame({ theme, section, children, task }: { theme: "light" | "dark"; section?: string; children: ReactNode; task?: boolean }) {
  return <div className="app sketch-app" data-theme={theme}>
    <main className="app-main" id="content">{children}</main>
    <nav className={task ? "nav nav-task" : "nav"} aria-label="Кабинет">
      <span className="nav-brand"><span className="brand-mark" aria-hidden="true">GD</span><span className="brand-text">Glow Data</span></span>
      <ul className="nav-list">
        {sections.map(item => <li key={item.key}>
          <a className="nav-link" href="#" aria-current={item.key === section ? "page" : undefined}><Icon name={item.icon} /><span>{item.label}</span></a>
        </li>)}
      </ul>
      <div className="nav-foot"><button type="button" className="profile-trigger" aria-label="Профиль и настройки">
        <span className="avatar avatar-me" aria-hidden="true">ОР</span>
        <span className="profile-trigger-text"><b>Ойдин Рашидова</b><small>Кабинет на Чиланзаре</small></span>
      </button></div>
    </nav>
  </div>;
}

export function SketchNote({ children, links }: { children: ReactNode; links?: { href: string; label: string }[] }) {
  return <aside className="sketch-note" aria-label="Пометка эскиза">
    <span><Icon name="info" />{children}</span>
    {links && <span className="sketch-note-links">{links.map(link => <Link key={link.href} href={link.href}>{link.label}</Link>)}</span>}
  </aside>;
}
