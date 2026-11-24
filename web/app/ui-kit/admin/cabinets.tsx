"use client";

import { Button, Empty, PageHeader } from "../../../components/ui";
import { DataTable, type DtColumn, type DtSet } from "../../../components/ui/data-table";
import { Health, SubStatus } from "../../../components/ui/insight";
import { toast } from "../../../components/ui/toast";
import { CABINETS, type Cabinet, agoText, daysSince, plural, shortDate } from "./data";

/* Эскиз «Кабинеты»: одна таблица. Наборы сверху — частые вопросы владельца («кто молчит», «у кого кончается пробный»). */

const tierText = (row: Cabinet) => row.tier === "pro" ? "Pro" : "Базовая";
const storage = (mb: number) => mb >= 1000 ? `${(mb / 1000).toLocaleString("ru-RU", { maximumFractionDigits: 1 })} ГБ` : `${mb} МБ`;

const columns: DtColumn<Cabinet>[] = [
  { key: "name", label: "Кабинет", cell: row => <><b>{row.name}</b><small>{row.owner} · {row.city}</small></>, sort: row => row.name },
  { key: "sub", label: "Подписка", cell: row => <SubStatus state={row.state} until={row.paidUntil && row.state !== "cancelled" && row.state !== "blocked" ? `${tierText(row)} · до ${shortDate(row.paidUntil)}` : tierText(row)} />, sort: row => row.paidUntil ?? "" },
  { key: "active", label: "Последний вход", cell: row => agoText(row.lastActive), sort: row => -daysSince(row.lastActive) },
  { key: "clients", label: "Клиентки", num: true, cell: row => row.clients, sort: row => row.clients },
  { key: "visits", label: "Приёмы за 30 дн.", num: true, cell: row => row.visits30, sort: row => row.visits30 },
  { key: "storage", label: "Фото", num: true, cell: row => `${row.photos} · ${storage(row.storageMb)}`, sort: row => row.storageMb },
  { key: "health", label: "Состояние", cell: row => <Health value={row.health} />, sort: row => ({ risk: 0, watch: 1, good: 2 })[row.health] },
  { key: "reg", label: "С нами с", num: true, cell: row => shortDate(row.registered), sort: row => row.registered },
];

const sets: DtSet<Cabinet>[] = [
  { key: "all", label: "Все", test: () => true, sort: { key: "active", dir: "asc" } },
  { key: "silent", label: "Молчат 7+ дней", test: row => daysSince(row.lastActive) >= 7 && row.state !== "cancelled", sort: { key: "active", dir: "asc" } },
  { key: "trial", label: "Пробный кончается", test: row => row.state === "trial" && !!row.paidUntil && daysSince(row.paidUntil) >= -3, sort: { key: "sub", dir: "asc" } },
  { key: "debt", label: "Не платят", test: row => row.state === "overdue", sort: { key: "sub", dir: "asc" } },
  { key: "pro", label: "Pro", test: row => row.tier === "pro" && row.state !== "trial", sort: { key: "visits", dir: "desc" } },
  { key: "new", label: "Новые за 30 дней", test: row => daysSince(row.registered) <= 30, sort: { key: "reg", dir: "desc" } },
  { key: "tash-pro", label: "Ташкент · Pro", saved: true, test: row => row.city === "Ташкент" && row.tier === "pro", sort: { key: "clients", dir: "desc" } },
];

export function CabinetsSketch() {
  const working = CABINETS.filter(item => daysSince(item.lastActive) < 7 && item.state !== "blocked").length;
  return <div className="page">
    <PageHeader title="Кабинеты" subtitle={`${CABINETS.length} кабинетов · ${working} работали за неделю`}
      actions={<Button icon="link">Пригласить</Button>} />
    <DataTable label="Кабинеты" rows={CABINETS} rowKey={row => row.id} columns={columns} sets={sets}
      noun={["кабинет", "кабинета", "кабинетов"]}
      search={row => `${row.name} ${row.owner} ${row.email} ${row.city}`}
      href={() => "/ui-kit/admin/cabinet"}
      onSaveSet={() => toast("Набор сохранён")}
      empty={<Empty icon="search" title="Таких кабинетов нет">Попробуйте другой набор или уберите поиск.</Empty>}
      card={row => ({
        title: row.name, sub: `${row.owner} · ${row.city}`,
        end: <><SubStatus state={row.state} /><Health value={row.health} /></>,
        facts: [`${tierText(row)}`, `вход ${agoText(row.lastActive)}`, `${row.clients} ${plural(row.clients, "клиентка", "клиентки", "клиенток")}`, `${row.visits30} ${plural(row.visits30, "приём", "приёма", "приёмов")} за 30 дн.`],
      })} />
  </div>;
}
