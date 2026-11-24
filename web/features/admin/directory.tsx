"use client";
import { useState } from "react";
import { ActionLink, Disclosure, Empty, Input, PageHeader, Sheet } from "../../components/ui";
import { DataTable, type DtColumn, type DtSet } from "../../components/ui/data-table";
import {
  cabinetName,
  cabinetUrl,
  bytes,
  day,
  expiry,
  addDays,
  type Cabinet,
  type FilterSpec,
  type SavedFilter,
} from "./model";
import { Clip, Health } from "../../components/ui/insight";
import { Subscription } from "./status";
import { cabinetHealth } from "./health";
import { AdminForm } from "./form";
const search = (c: Cabinet) => [c.cabinet_title, c.owner_name, c.email, c.source, c.tag].filter(Boolean).join(" ");
const columns = (date: string): DtColumn<Cabinet>[] => [
  {
    key: "name",
    label: "Кабинет",
    sort: (c) => cabinetName(c),
    cell: (c) => (
      <>
        <Clip strong text={cabinetName(c)} />
        {c.owner_name && <small><Clip text={c.owner_name} /></small>}
        <small><Clip text={[c.email, c.panel_kind === "training" ? "Учебный" : c.panel_kind === "internal" ? "Служебный" : ""].filter(Boolean).join(" · ")} /></small>
      </>
    ),
  },
  { key: "sub", label: "Подписка", sort: (c) => expiry(c) || "", cell: (c) => <Subscription c={c} /> },
  {
    key: "active",
    label: "Активность",
    sort: (c) => c.last_active || "",
    cell: (c) => (
      <>
        {day(c.last_active, true)}
        <br />
        <Health value={cabinetHealth(c, date).level} />
        <small><Clip text={cabinetHealth(c, date).reasons[0]?.text || "Работает регулярно"} /></small>
      </>
    ),
  },
  { key: "clients", label: "Клиентки", sort: (c) => c.clients, num: true, cell: (c) => c.clients },
  { key: "visits", label: "Приёмы · 30 дн.", sort: (c) => c.visits_30d, num: true, cell: (c) => c.visits_30d },
  {
    key: "photos",
    label: "Фото",
    sort: (c) => c.photos,
    num: true,
    cell: (c) => (
      <>
        {c.photos}
        <br />
        {bytes(c.storage_bytes)}
      </>
    ),
  },
  { key: "reg", label: "Регистрация", sort: (c) => c.registered_at || "", cell: (c) => day(c.registered_at) },
  { key: "source", label: "Источник", sort: (c) => c.source || "", cell: (c) => c.source || "—" },
];
export function Directory({
  rows,
  saved,
  date,
  initial,
}: {
  rows: Cabinet[];
  saved: SavedFilter[];
  date: string;
  initial?: string;
}) {
  const [table, setTable] = useState(false);
  const [spec, setSpec] = useState<FilterSpec | null>(null);
  const base: DtSet<Cabinet>[] = [
    { key: "all", label: "Все", test: () => true, sort: { key: "reg", dir: "desc" } },
    {
      key: "silent",
      label: "Молчат 7+ дней",
      test: (c) => ["silent", "at_risk"].includes(c.health),
      sort: { key: "active", dir: "asc" },
    },
    {
      key: "trial",
      label: "Пробный кончается",
      test: (c) =>
        c.status === "trial" && !!c.trial_until && c.trial_until >= date && c.trial_until <= addDays(date, 7),
    },
    { key: "overdue", label: "Без оплаты", test: (c) => c.status === "overdue" || c.status === "none" },
    { key: "pro", label: "Pro", test: (c) => c.tier === "pro" },
    { key: "basic", label: "Базовая", test: (c) => c.tier === "basic" },
    {
      key: "new",
      label: "Новые за 30 дней",
      test: (c) => !!c.registered_at && c.registered_at.slice(0, 10) >= addDays(date, -29),
    },
    { key: "risk", label: "Риск", test: (c) => cabinetHealth(c, date).level === "risk" },
    { key: "watch", label: "Нужно внимание", test: (c) => cabinetHealth(c, date).level === "watch" },
    { key: "healthy", label: "Работают", test: (c) => cabinetHealth(c, date).level === "good" },
    { key: "grant", label: "Можно выдать Pro", test: (c) => c.tier !== "pro" && !c.blocked },
  ];
  const sets = [
    ...base,
    ...saved.flatMap((s) => {
      const filters = s.filters,
        original = base.find((f) => f.key === filters?.filter);
      if (!original || typeof filters.query !== "string") return [];
      return [
        {
          key: s.id,
          label: s.name,
          saved: true,
          sort: filters.sort || undefined,
          test: (c: Cabinet) =>
            original.test(c) &&
            [filters.query, ...(filters.additional || [])].every((term) =>
              search(c).toLowerCase().includes(term.trim().toLowerCase()),
            ),
        },
      ];
    }),
  ];
  const first = sets.find((s) => s.key === initial);
  return (
    <>
      <PageHeader
        title="Кабинеты"
        subtitle={rows.length + " кабинетов · работали за неделю " + rows.filter((c) => c.health === "active").length}
        actions={
          <ActionLink href="/admin/sales?invite=new" icon="link">
            Пригласить
          </ActionLink>
        }
      />
      <div className="admin-directory-mode">
        <div className="seg" role="group" aria-label="Вид кабинетов">
          <button type="button" aria-pressed={!table} onClick={() => setTable(false)}>
            Список
          </button>
          <button type="button" aria-pressed={table} onClick={() => setTable(true)}>
            Таблица
          </button>
        </div>
      </div>
      <div className={table ? "admin-directory-grid" : undefined}>
        <DataTable
          label="Кабинеты"
          rows={rows}
          rowKey={(c) => c.cabinet_id}
          columns={columns(date)}
          sets={first ? [first, ...sets.filter((s) => s !== first)] : sets}
          search={search}
          noun={["кабинет", "кабинета", "кабинетов"]}
          href={(c) => cabinetUrl(c.cabinet_id) + (initial === "grant" ? "?edit=pro#subscription" : "")}
          card={(c) => ({
            title: cabinetName(c),
            sub: c.owner_name || c.email,
            end: <Health value={cabinetHealth(c, date).level} />,
            facts: [c.tag && "Метка: " + c.tag, <Subscription key="status" c={c} />, "Клиенток " + c.clients, "Приёмов за 30 дней " + c.visits_30d],
          })}
          bulk={(picked, clear) => {
            const ids = picked.map(c => c.cabinet_id).join(",");
            const trialIds = picked.filter(c => c.status === "trial" || (c.status === "overdue" && c.trial_until && !c.paid_until))
              .map(c => c.cabinet_id);
            return <>
              {trialIds.length > 0 && <AdminForm op="bulk_trial" label={"Продлить пробный на 7 дней · " + trialIds.length}
                create confirmation="Продлить пробный срок выбранным кабинетам?" onSaved={clear}>
                <input type="hidden" name="ids" value={trialIds.join(",")} />
              </AdminForm>}
              <Disclosure quiet summary="Пометить">
                <AdminForm op="bulk_tag" label="Поставить метку" create onSaved={clear}>
                  <input type="hidden" name="ids" value={ids} />
                  <Input name="tag" label="Метка" maxLength={80} />
                </AdminForm>
              </Disclosure>
            </>;
          }}
          empty={<Empty title="Таких кабинетов нет">Измените запрос или выберите другой набор.</Empty>}
          onSaveSet={(s) => {
            const parent = saved.find((f) => f.id === s.filter)?.filters;
            setSpec(
              parent
                ? {
                    ...s,
                    filter: parent.filter,
                    additional: [parent.query, ...(parent.additional || [])].filter(Boolean),
                  }
                : s,
            );
          }}
        />
      </div>
      <Sheet open={!!spec} title="Сохранить набор" onClose={() => setSpec(null)}>
        {spec && (
          <>
            <AdminForm op="filter" label="Записать набор" create onSaved={() => setSpec(null)}>
              <input type="hidden" name="filters" value={JSON.stringify(spec)} />
              <Input label="Название набора" name="name" required maxLength={80} />
            </AdminForm>
          </>
        )}
      </Sheet>
    </>
  );
}
