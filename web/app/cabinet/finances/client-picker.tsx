"use client";

import { useMemo, useState } from "react";
import { Icon, Sheet } from "../../../components/ui";
import { searchKey } from "../../../lib/translit";
import styles from "./client-picker.module.css";

type Choice = { id: string; name: string };
const pageSize = 30;

export function ClientPicker({ clients, selected, onPick }: {
  clients: Choice[]; selected: string | null; onPick: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const title = clients.find(item => item.id === selected)?.name ?? "Весь кабинет";
  return <div className="period-client-filter">
    <button className={`btn ${styles.trigger}`} type="button" aria-haspopup="dialog" aria-expanded={open}
      aria-label={`По клиенту · ${title}`} onClick={() => setOpen(true)}>
      <span>{title}</span><Icon name="chevron-down" />
    </button>
    <Sheet open={open} title="По клиенту" onClose={() => setOpen(false)}>
      {open && <Results clients={clients} selected={selected} onPick={id => {
        setOpen(false);
        if (id !== selected) onPick(id);
      }} />}
    </Sheet>
  </div>;
}

function Results({ clients, selected, onPick }: {
  clients: Choice[]; selected: string | null; onPick: (id: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const index = useMemo(() => clients.map(item => ({ item, lower: item.name.toLowerCase(), latin: searchKey(item.name) })), [clients]);
  const needle = text.trim().toLowerCase();
  const latin = searchKey(needle);
  const matches = useMemo(() => needle
    ? index.filter(row => row.lower.includes(needle) || (latin && row.latin.includes(latin)))
    : index, [index, needle, latin]);

  function option(id: string | null, label: string) {
    return <button type="button" key={id ?? "all"} aria-pressed={id === selected}
      className={styles.option} onClick={() => onPick(id)}>
      <span>{label}</span>{id === selected && <Icon name="check" />}
    </button>;
  }
  return <div className={styles.results} onKeyDown={e => {
    if (e.nativeEvent.isComposing || !["ArrowDown", "ArrowUp"].includes(e.key)) return;
    const items = Array.from(e.currentTarget.querySelectorAll<HTMLElement>("input,button"));
    const at = items.indexOf(e.target as HTMLElement);
    if (at < 0) return;
    e.preventDefault();
    items[at + (e.key === "ArrowDown" ? 1 : -1)]?.focus();
  }}>
    <div className="search"><Icon name="search" />
      <input type="search" data-autofocus="" autoComplete="off" aria-label="Поиск клиента" placeholder="Имя или фамилия"
        value={text} onChange={event => { setText(event.target.value); setLimit(pageSize); }} />
    </div>
    <div className={styles.status} role="status">{matches.length ? `Найдено: ${matches.length}` : "Совпадений нет. Проверьте имя."}</div>
    <div className={styles.list} key={needle}>
      {!needle && option(null, "Весь кабинет")}
      {matches.slice(0, limit).map(({ item }) => option(item.id, item.name))}
      {matches.length > limit && <button className="btn btn-ghost btn-block" type="button"
        onClick={() => setLimit(limit + pageSize)}>Показать ещё {Math.min(pageSize, matches.length - limit)}</button>}
    </div>
  </div>;
}
