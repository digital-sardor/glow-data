"use client";

import { contactGroups } from "./queue";
import { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import { ActionLink, Button, Empty, Section, Sheet, Stack, type IconName } from "../../components/ui";
import { ActionItem, ActionList } from "../../components/ui/cards";
import { dateText } from "../../lib/dates";
import type { DueItem } from "./data";
import { labels, reasons, type Localization, type Reason, type Templates } from "./messages";

export { ContactPreference } from "./contact-preference";
export const ContactComposer = dynamic(() => import("./contact-composer"));

const icons: Record<Reason, IconName> = {
  course: "course", repeat: "clock", control: "calendar-check", cancelled: "close", long: "clock", birthday: "sparkle", debt: "debt",
};

function reasonText(row: DueItem) {
  switch (row.kind) {
    case "course": return `${row.detail} · окно закончилось ${dateText(row.due)}`;
    case "repeat":
    case "control": return `${row.serviceName ?? row.detail} · с ${dateText(row.due)}`;
    case "cancelled": return `Запись на ${dateText(row.due)} отменена${row.serviceName ? " · " + row.serviceName : ""}`;
    case "long": return `Последний визит ${dateText(row.due)}${row.serviceName ? " · " + row.serviceName : ""}`;
    case "birthday": return dateText(row.due);
    case "debt": return "Остаток по оплате";
  }
}

export function Queue({ rows, templates, windows, initialReason }: { initialReason?: Reason; rows: DueItem[]; templates: Templates; windows: Record<string, Localization> }) {
  const [filter, setFilter] = useState<Reason | "all">(initialReason ?? "all");
  const [selected, setSelected] = useState<{ id: string; kind: Reason } | null>(null);
  // В группе — три строки и «Показать ещё N»: лента из 15 одинаковых строк не читается (круги критиков K).
  const [expanded, setExpanded] = useState<Reason[]>([]);
  const [search, setSearch] = useState("");
  const activeFilter = filter;
  const { groups, visible, clients } = useMemo(() => contactGroups(rows, reasons, activeFilter, search), [rows, activeFilter, search]);
  const items = groups.filter(group => group.rows.length || group.kind === activeFilter);
  const active = rows.find(row => row.clientId === selected?.id && row.kind === selected.kind);
  if (!rows.length) return <Empty icon="send" title="Пока некому напомнить">Здесь появятся клиентки, которым пора написать.</Empty>;

  return <Stack>
    <label className="field">
      <span className="visually-hidden">Поиск по имени или услуге</span>
      <input type="search" placeholder="Имя или услуга" value={search} onChange={event => setSearch(event.target.value)} />
    </label>
    <div className="chips chips-row" role="group" aria-label="Причина">
      <button type="button" className="chip" aria-pressed={activeFilter === "all"} onClick={() => setFilter("all")}>Все <span className="count">{clients.size}</span></button>
      {items.map(({ kind, rows }) => <button key={kind} type="button" className="chip" aria-pressed={activeFilter === kind}
        onClick={() => setFilter(kind)}>{labels[kind]} <span className="count">{rows.length}</span></button>)}
    </div>
    <div className="queue-groups">
    {!visible.length && <div role="status"><p>Совпадений нет</p>
      <Button variant="ghost" onClick={() => { setSearch(""); setFilter("all"); }}>Сбросить поиск и фильтр</Button>
    </div>}
    {visible.map(({ kind, rows }) =>
      <Section key={kind} title={labels[kind]} icon={icons[kind]} count={rows.length}>
        <ActionList label={labels[kind]}>
          {(activeFilter === kind || expanded.includes(kind) ? rows : rows.slice(0, 3)).map(row => <ActionItem key={row.clientId} title={row.name} reason={reasonText(row)} icon={icons[kind]}
            tone={kind === "debt" ? "bad" : kind === "course" ? "warn" : "accent"} amount={row.amount ?? undefined}
            amountLabel={row.amountLabel ?? undefined}
            meta={(row.lastSent || (clients.get(row.clientId)?.length ?? 0) > 1) && <>
              {clients.get(row.clientId)?.filter(other => other.kind !== kind).map(other =>
                <span key={other.kind} style={{display:"block"}}>{labels[other.kind]}{other.kind === "debt" && other.amount ? " · " + other.amount.toLocaleString("ru-RU") + " сум" : ""}</span>)}
              {row.lastSent && <>Последнее сообщение {dateText(row.lastSent)}</>}
            </>}
            action={<Button size="sm" variant="ghost" icon="send" aria-label={`Написать: ${row.name}`}
              onClick={() => setSelected({ id: row.clientId, kind })}>Написать</Button>} />)}
        </ActionList>
        {activeFilter !== kind && !expanded.includes(kind) && rows.length > 3 && <div className="action-more">
          <Button variant="ghost" size="sm" onClick={() => setExpanded(list => [...list, kind])}>Показать ещё {rows.length - 3}</Button>
        </div>}
      </Section>)}
    </div>
    <Sheet open={!!active} onClose={() => setSelected(null)} title={active ? `Написать: ${active.name}` : "Написать"}>
      {active && <ContactComposer key={active.clientId + active.kind} row={active}
        alternatives={rows.filter(row => row.clientId === active.clientId && row.kind !== active.kind)} templates={templates} serviceWindows={windows}>
        <ActionLink href={`/cabinet?client=${active.clientId}#quick-appointment`} icon="plus">Записать клиента</ActionLink>
        <ActionLink href={`/cabinet/clients/${active.clientId}#retention-contact`} variant="ghost">Журнал касаний</ActionLink>
      </ContactComposer>}
    </Sheet>
  </Stack>;
}
