import Link from "next/link";
import { SearchShortcut } from "./search-shortcut";
import type { ReactNode } from "react";
import { Icon, type IconName } from ".";
import "./admin.css";

/* UI kit v9 · оболочка панели владельца сервиса (D-053).
   Та же сетка, шрифт и токены, что у кабинета, но тёмная колонка разделов (на телефоне — тёмные верхняя и нижняя полосы)
   и подпись «Панель сервиса»: владелец с первого взгляда видит, что он не в кабинете косметолога. */

export type AdminSectionKey = "overview" | "cabinets" | "sales" | "billing" | "inbox" | "product" | "system" | "log";
export type AdminNavItem = { key: AdminSectionKey; label: string; icon: IconName; href: string; count?: number; tone?: "accent" | "bad" };

export const ADMIN_SECTIONS: Omit<AdminNavItem, "count" | "tone">[] = [
  { key: "overview", label: "Обзор", icon: "donut", href: "/admin" },
  { key: "cabinets", label: "Кабинеты", icon: "laptop", href: "/admin/cabinets" },
  { key: "sales", label: "Продажи", icon: "tag", href: "/admin/sales" },
  { key: "billing", label: "Оплаты и тарифы", icon: "card", href: "/admin/billing" },
  { key: "inbox", label: "Сообщения", icon: "send", href: "/admin/inbox" },
  { key: "product", label: "Продукт", icon: "bars", href: "/admin/product" },
  { key: "system", label: "Система", icon: "settings", href: "/admin/system" },
  { key: "log", label: "Журнал", icon: "table", href: "/admin/log" },
];

/** На телефоне внизу — четыре главных раздела и «Ещё»; остальные открываются из «Ещё». */
const PHONE_MAIN: AdminSectionKey[] = ["overview", "cabinets", "sales", "billing"];

export function AdminShell({ current, items, owner = "Сардор", theme, children, logout, search }: {
  current: AdminSectionKey; items: AdminNavItem[]; owner?: string;
  /** Только для эскизов: тема задаётся атрибутом; в приложении тему ставит корень документа. */ theme?: "light" | "dark";
  children: ReactNode; /** Кнопка или форма выхода. */ logout?: ReactNode;
  /** Показать «Найти» в колонке и в верхней полосе. Окно поиска открывает тот, кто слушает клик по [data-adm-search]. */ search?: boolean;
}) {
  // Почта в подписи — только имя до «@»: длинный адрес не ломает колонку; полностью — во всплывающей подсказке.
  const shown = owner.includes("@") ? owner.split("@")[0] : owner;
  const main = items.filter(item => PHONE_MAIN.includes(item.key));
  const rest = items.filter(item => !PHONE_MAIN.includes(item.key));
  const restCount = rest.reduce((total, item) => total + (item.count ?? 0), 0);
  const moreCurrent = rest.some(item => item.key === current);
  const link = (item: AdminNavItem, place: "rail" | "bar" | "more") =>
    <Link className={`adm-link adm-link-${place}`} href={item.href} prefetch={false} aria-current={item.key === current ? "page" : undefined}>
      <Icon name={item.icon} />
      <span className="adm-link-label">{place === "bar" && item.key === "billing" ? "Оплаты" : item.label}</span>
      {item.count ? <span className="adm-count" data-tone={item.tone} aria-label={`${item.count} новых`}>{item.count}</span> : null}
    </Link>;
  return <div className="adm" data-theme={theme}>
    <header className="adm-top">
      <Brand />
      {search && <button type="button" className="adm-top-search" data-adm-search="" aria-label="Найти: кабинет, лид или оплата"><Icon name="search" /></button>}
      <span className="adm-who" aria-label={`Вошли как ${owner}, владелец сервиса`}><span className="adm-avatar" aria-hidden="true">{owner.slice(0, 1).toUpperCase()}</span></span>
    </header>
    <nav className="adm-rail" aria-label="Панель сервиса">
      <Brand />
      {search && <button type="button" className="adm-link adm-link-rail adm-find" aria-keyshortcuts="Control+K Meta+K" data-adm-search=""><Icon name="search" /><span className="adm-link-label">Найти</span><SearchShortcut className="kbd" /></button>}
      <ul className="adm-list">{items.map(item => <li key={item.key} className={item.key==="system" ? "adm-group-start" : undefined}>{link(item, "rail")}</li>)}</ul>
      <div className="adm-rail-foot">
        <span className="adm-me" title={owner} data-layout-ok>{/* длинная учётка режется многоточием, полностью — в подсказке */}<span className="adm-avatar" aria-hidden="true">{owner.slice(0, 1).toUpperCase()}</span><span><b>{shown}</b><small>Владелец сервиса</small></span></span>
        {logout}
      </div>
    </nav>
    <main className="adm-main" id="content">{children}</main>
    <nav className="adm-bar" aria-label="Панель сервиса, разделы">
      <ul>
        {main.map(item => <li key={item.key}>{link(item, "bar")}</li>)}
        <li>
          <details className="adm-more">
            <summary className="adm-link adm-link-bar" aria-current={moreCurrent ? "page" : undefined}>
              <Icon name="menu" /><span className="adm-link-label">Ещё</span>
              {restCount ? <span className="adm-count" data-tone="accent" aria-label={`${restCount} новых`}>{restCount}</span> : null}
            </summary>
            <div className="adm-more-panel">
              <ul>{rest.map(item => <li key={item.key}>{link(item, "more")}</li>)}</ul>
              {logout && <div className="adm-more-foot">{logout}</div>}
            </div>
          </details>
        </li>
      </ul>
    </nav>
  </div>;
}

function Brand() {
  return <span className="adm-brand">
    <span className="adm-mark" aria-hidden="true">GD</span>
    <span className="adm-brand-text"><b>Glow Data</b><small>Панель сервиса</small></span>
  </span>;
}
