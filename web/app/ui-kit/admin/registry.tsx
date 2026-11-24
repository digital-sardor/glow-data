import type { ReactNode } from "react";
import { Icon } from "../../../components/ui";
import { ADMIN_SECTIONS, AdminShell, type AdminSectionKey } from "../../../components/ui/admin-shell";
import { CabinetSketch } from "./cabinet";
import { CabinetsSketch } from "./cabinets";
import { INBOX, LEADS, TODAY } from "./data";
import { OverviewSketch } from "./overview";
import { CabinetsQ2Sketch } from "./q2/cabinets";
import { OverviewPultSketch } from "./q2/overview";
import { CabinetQ2Sketch, InvoiceSketch, LeadSketch, LogQ2Sketch, MoneySketch, ProductQ2Sketch, SystemQ2Sketch } from "./q2/screens";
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
  // Очередь 2 (AK2): по ним собирает поток AC.
  { key: "q2-overview", title: "Очередь 2 · Обзор-пульт", section: "overview", render: () => <OverviewPultSketch /> },
  { key: "q2-cabinets", title: "Очередь 2 · Кабинеты: здоровье, выбор нескольких", section: "cabinets", render: () => <CabinetsQ2Sketch /> },
  { key: "q2-cabinet", title: "Очередь 2 · Карточка кабинета: касания, что написать", section: "cabinets", render: () => <CabinetQ2Sketch /> },
  { key: "q2-lead", title: "Очередь 2 · Карточка лида", section: "sales", render: () => <LeadSketch /> },
  { key: "q2-invoice", title: "Очередь 2 · Счёт на оплату", section: "billing", render: () => <InvoiceSketch /> },
  { key: "q2-money", title: "Очередь 2 · Деньги сервиса", section: "billing", render: () => <MoneySketch /> },
  { key: "q2-product", title: "Очередь 2 · Продукт: по кабинетам, просьбы, идеи", section: "product", render: () => <ProductQ2Sketch /> },
  { key: "q2-system", title: "Очередь 2 · Система: лимиты, проверка, вход", section: "system", render: () => <SystemQ2Sketch /> },
  { key: "q2-log", title: "Очередь 2 · Журнал: фильтры, было → стало", section: "log", render: () => <LogQ2Sketch /> },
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
