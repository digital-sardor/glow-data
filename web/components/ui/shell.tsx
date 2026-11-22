"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from ".";

const sections: { href: string; label: string; icon: IconName }[] = [
  { href: "/cabinet", label: "Сегодня", icon: "today" },
  { href: "/cabinet/clients", label: "Клиенты", icon: "clients" },
  { href: "/cabinet/stock", label: "Препараты", icon: "stock" },
  { href: "/cabinet/finances", label: "Финансы", icon: "finance" },
];

function current(pathname: string, href: string) {
  if (href === "/cabinet") return pathname === "/cabinet" || pathname.startsWith("/cabinet/appointments");
  return pathname.startsWith(href);
}

export function CabinetNav({ logout }: { logout: ReactNode }) {
  const pathname = usePathname();
  // Экраны-задачи на телефоне идут без нижней панели: промах мимо главной кнопки не уводит с экрана.
  const task = pathname.startsWith("/cabinet/appointments/");
  return <nav className={task ? "nav nav-task" : "nav"} aria-label="Кабинет">
    <Link href="/cabinet" className="nav-brand" aria-label="Glow Data, на «Сегодня»" tabIndex={-1}>
      <span className="brand-mark" aria-hidden="true">GD</span><span className="brand-text">Glow Data</span>
    </Link>
    <ul className="nav-list">
      {sections.map(section => <li key={section.href}>
        <Link className="nav-link" href={section.href} aria-current={current(pathname, section.href) ? "page" : undefined}>
          <Icon name={section.icon} /><span>{section.label}</span>
        </Link>
      </li>)}
    </ul>
    <div className="nav-foot">
      <ThemeSwitch />
      {logout}
    </div>
  </nav>;
}

export function ThemeSwitch() {
  const [theme, setTheme] = useState<"light" | "dark">("light");
  useEffect(() => { setTheme(document.documentElement.dataset.theme === "dark" ? "dark" : "light"); }, []);
  function choose(next: "light" | "dark") {
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("glow-theme", next); } catch { /* закрытый режим браузера */ }
  }
  return <div className="theme-switch" role="group" aria-label="Тема">
    <div className="seg">
      <button type="button" aria-pressed={theme === "light"} onClick={() => choose("light")} aria-label="Светлая тема" title="Светлая"><Icon name="sun" /></button>
      <button type="button" aria-pressed={theme === "dark"} onClick={() => choose("dark")} aria-label="Тёмная тема" title="Тёмная"><Icon name="moon" /></button>
    </div>
  </div>;
}

/** Одна кнопка смены темы — для узкого экрана, где нет боковой панели. */
export function ThemeToggle() {
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(document.documentElement.dataset.theme === "dark"); }, []);
  function toggle() {
    const next = dark ? "light" : "dark";
    setDark(!dark);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("glow-theme", next); } catch { /* закрытый режим браузера */ }
  }
  return <button type="button" className="icon-btn only-narrow" onClick={toggle}
    aria-label={dark ? "Светлая тема" : "Тёмная тема"} title={dark ? "Светлая тема" : "Тёмная тема"}>
    <Icon name={dark ? "sun" : "moon"} />
  </button>;
}

/** Повторяет выбор темы после отрисовки на клиенте (страницы «Не найдено» строятся без начального скрипта). */
export function ThemeSync() {
  useEffect(() => {
    try {
      const theme = localStorage.getItem("glow-theme");
      if (theme === "dark" || theme === "light") document.documentElement.dataset.theme = theme;
    } catch { /* закрытый режим браузера */ }
  }, []);
  return null;
}
