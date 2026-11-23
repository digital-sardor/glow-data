"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from ".";
import { ProfileButton } from "./profile-menu";

const sections: { href: string; label: string; icon: IconName }[] = [
  { href: "/cabinet", label: "Сегодня", icon: "today" },
  { href: "/cabinet/clients", label: "Клиенты", icon: "clients" },
  { href: "/cabinet/stock", label: "Препараты", icon: "stock" },
  { href: "/cabinet/finances", label: "Финансы", icon: "finance" },
  { href: "/cabinet/analytics", label: "Аналитика", icon: "bars" },
];

function current(pathname: string, href: string) {
  if (href === "/cabinet") return pathname === "/cabinet" || pathname.startsWith("/cabinet/appointments");
  return pathname.startsWith(href);
}

export function CabinetNav() {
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
    {/* «Выйти» и тема — в меню профиля (D-026): на ноутбуке аватар внизу панели, на телефоне — в шапке раздела. */}
    <div className="nav-foot"><ProfileButton place="nav" /></div>
  </nav>;
}

export { ThemeWatch as ThemeSync } from "./profile-menu";
