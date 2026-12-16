"use client";

import { ChoiceLoader } from "../../../components/clients/choice-loader";
import { choiceLabel, type ClientChoice as Choice } from "../../../lib/client-choice";
import { useMemo, useState } from "react";
import { Icon, Sheet } from "../../../components/ui";
import { searchKey } from "../../../lib/translit";
import styles from "./client-picker.module.css";

const pageSize = 30;

export function ClientPicker({ selectedLabel, selected, onPick }: {
  selectedLabel: string|null; selected: string | null; onPick: (id: string | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const title = selectedLabel ?? "Весь кабинет";
  return <div className="period-client-filter">
    <button className={`btn ${styles.trigger}`} type="button" aria-haspopup="dialog" aria-expanded={open}
      aria-label={`По клиенту · ${title}`} onClick={() => setOpen(true)}>
      <span>{title}</span><Icon name="chevron-down" />
    </button>
    <Sheet open={open} title="По клиенту" onClose={() => setOpen(false)}>
      <ChoiceLoader inline={null} purpose="finance">{(clients,feedback)=><Results feedback={feedback} clients={clients} selected={selected} onPick={id => {
        setOpen(false);
        if (id !== selected) onPick(id);
      }} />}</ChoiceLoader>
    </Sheet>
  </div>;
}

function Results({ clients, selected, onPick, feedback }: {
  feedback:React.ReactNode;
  clients: Choice[]; selected: string | null; onPick: (id: string | null) => void;
}) {
  const [text, setText] = useState("");
  const [limit, setLimit] = useState(pageSize);
  const index = useMemo(() => clients.map(item => ({ item, lower: choiceLabel(item).toLowerCase(), latin: searchKey(item.name) })), [clients]);
  const needle = text.trim().toLowerCase();
  const latin = searchKey(needle);
  const matches = useMemo(() => needle
    ? index.filter(row => row.lower.includes(needle) || (latin && row.latin.includes(latin)))
    : selected ? [...index.filter(row => row.item.id === selected), ...index.filter(row => row.item.id !== selected)] : index,
    [index, needle, latin, selected]);

  function option(id: string | null, label: string, detail?: string) {
    return <button type="button" key={id ?? "all"} aria-pressed={id === selected}
      className={styles.option} onClick={() => onPick(id)}>
      <span>{label}</span>{detail && <span className={styles.detail}>{detail}</span>}{id === selected && <Icon name="check" />}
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
    {feedback ? <div className={styles.list}>{feedback}</div> : <>
    <div className={styles.status} role="status">{matches.length > limit
      ? `Показано ${limit} из ${matches.length}`
      : matches.length ? `Найдено: ${matches.length}` : "Совпадений нет. Проверьте имя."}</div>
    <div className={styles.list} key={needle}>
      {!needle && option(null, "Весь кабинет")}
      {matches.slice(0, limit).map(({ item }) => option(item.id, item.name, item.detail))}
      {matches.length > limit && <button className="btn btn-ghost btn-block" type="button"
        onClick={event => {
          const list = event.currentTarget.parentElement;
          const firstNew = limit + (needle ? 0 : 1);
          setLimit(limit + pageSize);
          requestAnimationFrame(() => {
            const next = list?.children[firstNew];
            if (next instanceof HTMLButtonElement && next.isConnected) {
              next.focus({ preventScroll: true });
              next.scrollIntoView({ block: "nearest" });
            }
          });
        }}>Показать ещё {Math.min(pageSize, matches.length - limit)}</button>}
    </div>
    </>}
  </div>;
}
