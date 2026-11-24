"use client";

import { Button, Empty, PageHeader } from "../../../../components/ui";
import { DataTable, type DtColumn, type DtSet } from "../../../../components/ui/data-table";
import { Clip, Health, SubStatus } from "../../../../components/ui/insight";
import { toast } from "../../../../components/ui/toast";
import { CABINETS, type Cabinet, agoText, daysSince, plural, shortDate } from "../data";
import { reasons } from "./data";

/* Очередь 2 · таблица кабинетов. Первая ячейка — название и имя косметолога (почта — только в карточке);
   «Здоровье» — оценка и главная причина словами; выбор нескольких строк — продлить пробный, пометить, написать. */

const tierText = (row: Cabinet) => row.tier === "pro" ? "Pro" : "Базовая";
const why = (row: Cabinet) => reasons(row)[0].text;
const rank = { risk: 0, watch: 1, good: 2 } as const;

const columns: DtColumn<Cabinet>[] = [
  { key: "name", label: "Кабинет", cell: row => <><Clip text={row.name} strong /><Clip text={`${row.owner} · ${row.city}`} /></>, sort: row => row.name },
  { key: "health", label: "Здоровье", cell: row => <span className="dt-two"><Health value={row.health} />{row.health !== "good" && <Clip text={why(row)} />}</span>, sort: row => rank[row.health] },
  { key: "sub", label: "Подписка", cell: row => <SubStatus state={row.state} until={row.paidUntil && row.state !== "cancelled" && row.state !== "blocked" ? `${tierText(row)} · до ${shortDate(row.paidUntil)}` : tierText(row)} />, sort: row => row.paidUntil ?? "" },
  { key: "active", label: "Вход", cell: row => agoText(row.lastActive), sort: row => -daysSince(row.lastActive) },
  { key: "visits", label: "Приёмы за 30 дн.", num: true, cell: row => row.visits30, sort: row => row.visits30 },
  { key: "clients", label: "Клиентки", num: true, cell: row => row.clients, sort: row => row.clients },
];

const sets: DtSet<Cabinet>[] = [
  { key: "all", label: "Все", test: () => true, sort: { key: "health", dir: "asc" } },
  { key: "risk", label: "Под риском", test: row => row.health === "risk" && row.state !== "cancelled", sort: { key: "active", dir: "asc" } },
  { key: "watch", label: "Притихли", test: row => row.health === "watch", sort: { key: "active", dir: "asc" } },
  { key: "trial", label: "Пробный кончается", test: row => row.state === "trial" && !!row.paidUntil && daysSince(row.paidUntil) >= -3, sort: { key: "sub", dir: "asc" } },
  { key: "debt", label: "Не платят", test: row => row.state === "overdue", sort: { key: "sub", dir: "asc" } },
  { key: "new", label: "Новые за 30 дней", test: row => daysSince(row.registered) <= 30, sort: { key: "visits", dir: "desc" } },
  { key: "tash-pro", label: "Ташкент · Pro", saved: true, test: row => row.city === "Ташкент" && row.tier === "pro", sort: { key: "visits", dir: "desc" } },
];

export function CabinetsQ2Sketch() {
  const working = CABINETS.filter(item => daysSince(item.lastActive) < 7 && item.state !== "blocked").length;
  const risk = CABINETS.filter(item => item.health === "risk" && item.state !== "cancelled").length;
  return <div className="page">
    <PageHeader title="Кабинеты" subtitle={`${CABINETS.length} кабинетов · ${working} работали за неделю · ${risk} под риском`}
      actions={<Button icon="link">Пригласить</Button>} />
    <DataTable label="Кабинеты" rows={CABINETS} rowKey={row => row.id} columns={columns} sets={sets}
      noun={["кабинет", "кабинета", "кабинетов"]} placeholder="Название, имя или город"
      search={row => `${row.name} ${row.owner} ${row.city}`}
      href={() => "/ui-kit/admin/q2-cabinet"}
      onSaveSet={() => toast("Набор сохранён")}
      bulk={(picked, clear) => <>
        <Button size="sm" icon="clock" onClick={() => { toast(`Пробный продлён у ${picked.length}`); clear(); }}>Продлить пробный на 7 дней</Button>
        <Button size="sm" icon="send" onClick={() => toast("Откроется шаблон письма")}>Написать</Button>
        <Button size="sm" icon="tag" onClick={() => toast("Метка добавлена")}>Пометить</Button>
      </>}
      empty={<Empty icon="search" title="Таких кабинетов нет">Попробуйте другой набор или уберите поиск.</Empty>}
      card={row => ({
        title: row.name, sub: row.health === "good" ? row.owner : `${row.owner} · ${why(row)}`,
        end: <Health value={row.health} />,
        facts: [<SubStatus key="s" state={row.state} />, `${row.visits30} ${plural(row.visits30, "приём", "приёма", "приёмов")} за 30 дн.`],
      })} />
  </div>;
}
