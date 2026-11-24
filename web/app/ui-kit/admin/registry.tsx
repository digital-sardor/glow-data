import type { ReactNode } from "react";
import { Icon } from "../../../components/ui";
import { ADMIN_SECTIONS, AdminShell, type AdminSectionKey } from "../../../components/ui/admin-shell";
import { CabinetSketch } from "./cabinet";
import { CabinetsSketch } from "./cabinets";
import { INBOX, LEADS, TODAY } from "./data";
import { OverviewSketch } from "./overview";
import { BillingSketch, InboxSketch, LogSketch, ProductSketch, SalesSketch, SystemSketch } from "./sections";

/* Реестр эскизов панели владельца сервиса: ключ адреса → раздел, экран. Собирает поток AB. */

export type AdminSketch = { key: string; title: string; section: AdminSectionKey; render: () => ReactNode };

export const ADMIN_SKETCHES: AdminSketch[] = [
  { key: "overview", title: "Обзор", section: "overview", render: () => <OverviewSketch /> },
  { key: "cabinets", title: "Кабинеты: таблица, наборы, поиск", section: "cabinets", render: () => <CabinetsSketch /> },
  { key: "cabinet", title: "Карточка кабинета", section: "cabinets", render: () => <CabinetSketch /> },
  { key: "sales", title: "Продажи: доска лидов, приглашения, итоги", section: "sales", render: () => <SalesSketch /> },
  { key: "billing", title: "Оплаты и тарифы", section: "billing", render: () => <BillingSketch /> },
  { key: "inbox", title: "Сообщения: входящие и «Что нового»", section: "inbox", render: () => <InboxSketch /> },
  { key: "product", title: "Продукт: функции, воронка, когорты", section: "product", render: () => <ProductSketch /> },
  { key: "system", title: "Система: флажки, режимы, ошибки", section: "system", render: () => <SystemSketch /> },
  { key: "log", title: "Журнал действий", section: "log", render: () => <LogSketch /> },
];

export function AdminFrame({ theme, section, children }: { theme: "light" | "dark"; section: AdminSectionKey; children: ReactNode }) {
  const counts: Partial<Record<AdminSectionKey, { count: number; tone?: "accent" | "bad" }>> = {
    sales: { count: LEADS.filter(lead => lead.due === TODAY).length },
    inbox: { count: INBOX.filter(item => item.state === "new").length, tone: "accent" },
  };
  const items = ADMIN_SECTIONS.map(item => ({ ...item, href: sketchHref(item.key), ...counts[item.key] }));
  return <AdminShell current={section} items={items} theme={theme}
    logout={<button type="button" className="adm-link adm-link-rail adm-logout"><Icon name="logout" /><span className="adm-link-label">Выйти</span></button>}>
    {children}
  </AdminShell>;
}

function sketchHref(key: AdminSectionKey) {
  const own = ADMIN_SKETCHES.find(item => item.section === key);
  return own ? `/ui-kit/admin/${own.key}` : `/ui-kit/admin#${key}`;
}
