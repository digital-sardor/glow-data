"use client";
import { ownerGroups, endsWithin } from "./owner-metrics";
import { useEffect, useMemo, useState } from "react";
import { ActionLink, Disclosure, Empty, Input, PageHeader, Sheet, Tag } from "../../components/ui";
import { DataTable, type DtColumn, type DtSet } from "../../components/ui/data-table";
import {
  cabinetName,
  cabinetLabels,
  tashkentDay,
  cabinetUrl,
  money,
  day,
  expiry,
  addDays,
  type Cabinet,
  type FilterSpec,
  type SavedFilter,
} from "./model";
import { Clip, Health } from "../../components/ui/insight";
import { Subscription, trialEnded } from "./status";
import { cabinetHealth } from "./health";
import { AdminForm } from "./form";
const search = (c: Cabinet) => [c.cabinet_title, c.owner_name, c.email, c.contact, c.source, c.tag].filter(Boolean).join(" ");
const compactStatus = {
  trial: "Пробный", active: "Оплачен", overdue: "Просрочен", cancelled: "Отменён", none: "Неактивен",
};
const columns = (date: string, labels: ReturnType<typeof cabinetLabels>): DtColumn<Cabinet>[] => [
  {
    key: "name",
    label: "Кабинет",
    sort: (c) => cabinetName(c),
    cell: (c) => (
      <>
        <Clip strong text={cabinetName(c)} />
        <small><Clip text={[labels.detail(c), c.panel_kind === "training" ? "учебный" : c.panel_kind === "internal" ? "служебный" : ""].filter(Boolean).join(" · ")} /></small>
      </>
    ),
  },
  { key: "sub", label: "Подписка", sort: (c) => expiry(c) || "", cell: (c) => <Subscription c={c} /> },
  {
    key: "active",
    label: "Здоровье",
    sort: (c) => c.last_active || "",
    cell: (c) => (
      <>
        <Health value={cabinetHealth(c, date).level} />
        <small><Clip text={cabinetHealth(c, date).reasons[0]?.text || "Работает регулярно"} /></small>
      </>
    ),
  },
  { key: "visits", label: "Приёмы · 30 дн.", sort: (c) => c.visits_30d, num: true, cell: (c) => c.visits_30d },
  { key: "reg", label: "Регистрация", sort: (c) => c.registered_at || "", cell: (c) => day(c.registered_at) },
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
  const labels = useMemo(() => cabinetLabels(rows), [rows]);
  const [table, setTable] = useState(false);
  const [dense,setDense]=useState(false);
  useEffect(()=>{
    try{setDense(localStorage.getItem("glow.directory.compact")==="1")}catch{}
  },[]);
  function toggleDensity(){
    setDense(!dense);
    try{localStorage.setItem("glow.directory.compact",dense?"0":"1")}catch{}
  }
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
        c.status === "trial" && endsWithin(c,date),
    },
    // «Просрочили» — то же правило, что в «Обзоре» и «Оплатах»; кабинеты без подписки — отдельным набором (P2: 31 / 38).
    { key: "overdue", label: "Просрочили оплату", test: (c) => c.status === "overdue" },
    // Первые шесть наборов видны сразу (частые вопросы: кто не платит, у кого кончается пробный, кто под риском); остальные — под «Ещё».
    { key: "risk", label: "Риск", test: (c) => cabinetHealth(c, date).level === "risk" },
    { key: "watch", label: "Нужно внимание", test: (c) => cabinetHealth(c, date).level === "watch" },
    { key: "pro", label: "Pro", test: (c) => c.tier === "pro" },
    { key: "basic", label: "Базовая", test: (c) => c.tier === "basic" },
    {
      key: "new",
      label: "Новые за 30 дней",
      test: (c) => !!c.registered_at && tashkentDay(c.registered_at) >= addDays(date, -29) && tashkentDay(c.registered_at) <= date,
    },
    { key: "healthy", label: "Работают", test: (c) => cabinetHealth(c, date).level === "good" },
    { key: "grant", label: "Можно выдать Pro", test: (c) => c.tier !== "pro" && !c.blocked },
    { key: "none", label: "Без подписки", test: (c) => c.status === "none" },
    ...Object.entries(ownerGroups(date)).map(([key,group])=>({key,...group})),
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
        subtitle={"Всего " + rows.length + " · работали за неделю " + rows.filter((c) => c.health === "active").length}
        actions={
          <>
          <button type="button" onClick={toggleDensity} className="btn btn-sm directory-density" aria-pressed={dense}>Плотные строки</button>
          <ActionLink href="/admin/sales?invite=new" icon="link">
            Пригласить
          </ActionLink></>
        }
      />
      <div className={table ? "directory-owner admin-directory-grid" : "directory-owner"} data-dense={dense||undefined}>
        <DataTable
          mode={<div className="admin-directory-mode">
        <div className="seg" role="group" aria-label="Вид кабинетов">
          <button type="button" aria-pressed={!table} onClick={() => setTable(false)}>
            Список
          </button>
          <button type="button" aria-pressed={table} onClick={() => setTable(true)}>
            Таблица
          </button>
        </div>
      </div>}
          label="Кабинеты"
          placeholder="Поиск кабинета"
          rows={rows}
          rowKey={(c) => c.cabinet_id}
          columns={columns(date, labels)}
          sets={first ? [first, ...sets.filter((s) => s !== first)] : sets}
          search={search}
          noun={["кабинет", "кабинета", "кабинетов"]}
          onSetChange={key => {
            // В адресе только идентификатор набора. Поисковая строка может содержать контакты.
            const url = new URL(window.location.href);
            if (key === "all") url.searchParams.delete("set");
            else url.searchParams.set("set", key);
            window.history.replaceState(window.history.state, "", url);
          }}
          href={(c, activeKey) => cabinetUrl(c.cabinet_id) + (activeKey === "grant" ? "?edit=pro#subscription" : "")}
          compactSelection
          card={(c) => ({
            selectionLabel: labels.label(c),
            title: cabinetName(c),
            sub: <>
              <span className="adm-desktop">{[labels.detail(c), cabinetHealth(c, date).reasons[0]?.text].filter(Boolean).join(" · ")}</span>
              <span className="adm-mobile adm-directory-detail">{labels.detail(c)}</span>
            </>,
            end: <>
              <span className="adm-desktop"><Health value={cabinetHealth(c, date).level} /></span>
              <span className="adm-mobile adm-directory-state">
                <Tag tone={c.blocked || c.status === "overdue" ? "bad" : c.status === "active" ? "good" : "neutral"}>
                  {c.blocked ? "Закрыт" : trialEnded(c, date) ? "Пробный завершён" : compactStatus[c.status]}
                </Tag>
                {c.status === "overdue" && c.price_sum != null && <span>{money(c.price_sum)}</span>}
              </span>
            </>,
            facts: [<Subscription key="status" c={c} />, "Приёмы за 30 дней · " + c.visits_30d, c.tag && "Метка: " + c.tag],
          })}
          bulk={(picked, clear) => {
            const ids = picked.map(c => c.cabinet_id).join(",");
            const blocked = picked.filter(c => c.status === "trial" && c.blocked);
            const trialIds = picked.filter(c => c.status === "trial" && !c.blocked)
              .map(c => c.cabinet_id);
            return <>
              {blocked.length > 0 && <p role="status" className="field-hint">
                Продление недоступно для заблокированных кабинетов · {blocked.length}. {blocked.slice(0,5).map(labels.label).join(", ")}
                {blocked.length > 5 && ` и ещё ${blocked.length-5}`}
              </p>}
              {trialIds.length > 0 && <AdminForm op="bulk_trial" label={"Продлить пробный на 7 дней · " + trialIds.length}
                create confirmation={["Продлить пробный срок на 7 дней?", ...picked.filter(c => trialIds.includes(c.cabinet_id)).slice(0, 5).map(labels.label),
                  trialIds.length > 5 ? `И ещё ${trialIds.length - 5}` : ""].filter(Boolean).join("\n")} onSaved={clear}>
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
