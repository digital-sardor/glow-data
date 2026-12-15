"use client";

import Link, { useLinkStatus } from "next/link";
import { usePathname } from "next/navigation";
import { Icon, type IconName } from ".";
import styles from "../../app/cabinet/navigation.module.css";
import { GrowthSearchButton } from "../../features/growth/launcher";
import { ProfileButton } from "./profile-menu";

const sections: { href: string; label: string; icon: IconName; count?: "today" | "clients" }[] = [
  { href: "/cabinet", label: "Сегодня", icon: "today", count: "today" },
  { href: "/cabinet/clients", label: "Клиенты", icon: "clients", count: "clients" },
  { href: "/cabinet/stock", label: "Препараты", icon: "stock" },
  { href: "/cabinet/finances", label: "Финансы", icon: "finance" },
  { href: "/cabinet/analytics", label: "Аналитика", icon: "bars" },
];

function current(pathname: string, href: string) {
  if (href === "/cabinet") return pathname === "/cabinet" || pathname.startsWith("/cabinet/appointments");
  return pathname.startsWith(href);
}

/** Пока раздел грузится, полоса сверху экрана и подсветка нажатого раздела (находка T2-04):
    при медленной сети видно, что нажатие принято. Каркас самих «Финансов» — внутри страницы, после проверки клиента. */
function Pending() {
  const { pending } = useLinkStatus();
  return pending ? <span className="nav-pending" role="progressbar" aria-label="Раздел загружается" /> : null;
}

export function CabinetNav({ counts }: { counts: { today: number; clients: number } }) {
  const pathname = usePathname();
  // Экраны-задачи на телефоне идут без нижней панели: промах мимо главной кнопки не уводит с экрана.
  const task = pathname.startsWith("/cabinet/appointments/");
  return <nav className={`nav ${styles.nav}${task ? " nav-task" : ""}`} aria-label="Кабинет">
    <Link prefetch={false} href="/cabinet" className="nav-brand" aria-label="Glow Data, на «Сегодня»" tabIndex={-1}>
      <span className="brand-mark" aria-hidden="true">GD</span><span className="brand-text">Glow Data</span>
    </Link>
    <ul className="nav-list">
      {sections.map(section => <li key={section.href}>
        <Link className="nav-link" href={section.href} prefetch={false} aria-label={section.label}
          aria-description={section.count && `${section.count === "today" ? "Записей сегодня" : "Клиентов в кабинете"}: ${counts[section.count]}`} aria-current={current(pathname, section.href) ? "page" : undefined}>
          <Icon name={section.icon} weight="duotone" />{section.icon === "stock" ? <><span className="stock-long">{section.label}</span><span className="stock-short">Склад</span></> : <span>{section.label}</span>}
          {section.count && <span className={`count ${styles.sidebarCount}`} aria-hidden="true">{counts[section.count].toLocaleString("ru-RU")}</span>}
          <Pending />
        </Link>
      </li>)}
    </ul>
    {/* «Выйти» и тема — в меню профиля (D-026): на ноутбуке аватар внизу панели, на телефоне — в шапке раздела. */}
    <div className="nav-foot"><GrowthSearchButton /><ProfileButton place="nav" /></div>
  </nav>;
}

export { ThemeWatch as ThemeSync } from "./profile-menu";
