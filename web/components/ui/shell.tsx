"use client";

import Link, { useLinkStatus } from "next/link";
import { useEffect, useRef, useState } from "react";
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
  const [intent, setIntent] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  function cancelIntent() { window.clearTimeout(timer.current); }
  useEffect(() => {
    setIntent(null);
    return cancelIntent;
  }, [pathname]);
  function prepare(href: string, delay: number) {
    cancelIntent();
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    // Подготовка до loading.tsx даёт выигрыш на этих двух маршрутах.
    // Для остальных сохраняем обычный переход без дополнительных запросов.
    if (href === pathname || !["/cabinet/stock", "/cabinet/analytics"].includes(href) || !navigator.onLine ||
        connection?.saveData || ["slow-2g", "2g"].includes(connection?.effectiveType ?? "")) return;
    if (delay) timer.current = window.setTimeout(() => setIntent(href), delay);
    else setIntent(href);
  }
  // Экраны-задачи на телефоне идут без нижней панели: промах мимо главной кнопки не уводит с экрана.
  const task = pathname.startsWith("/cabinet/appointments/");
  return <nav className={`nav ${styles.nav}${task ? " nav-task" : ""}`} aria-label="Кабинет">
    <Link prefetch={false} href="/cabinet" className="nav-brand" aria-label="Glow Data, на «Сегодня»" tabIndex={-1}>
      <span className="brand-mark" aria-hidden="true">GD</span><span className="brand-text">Glow Data</span>
    </Link>
    <ul className="nav-list">
      {sections.map(section => <li key={section.href}>
        <Link className="nav-link" href={section.href} prefetch={intent === section.href ? null : false} aria-label={section.label}
          onPointerEnter={event => { if (event.pointerType === "mouse") prepare(section.href, 100); }}
          onPointerLeave={cancelIntent} onBlur={cancelIntent}
          onFocus={event => { if (event.currentTarget.matches(":focus-visible")) prepare(section.href, 100); }}
          onTouchStart={() => prepare(section.href, 0)}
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
