"use client";

import { useRef, useState, type ReactNode } from "react";
import { Tag } from "../../components/ui";
import { day, inboxStates, type Message } from "./model";

type Entry = { message: Message; name: string; reply: ReactNode };

/** Формы открытых обращений остаются смонтированными при смене строки,
 * чтобы не потерять заметку. Сохранённый статус приходит от сервера. */
export function InboxDesk({ items }: { items: Entry[] }) {
  const [selected, setSelected] = useState("");
  const [visited, setVisited] = useState<Set<string>>(() => new Set());
  const buttons = useRef(new Map<string, HTMLButtonElement>());
  const active = items.find(item => item.message.id === selected) ?? items[0];
  if (!active) return null;
  function select(next: Entry) {
    const id = next.message.id;
    setVisited(previous => new Set([...previous, active.message.id, id]));
    setSelected(id);
    buttons.current.get(id)?.focus({ preventScroll: true });
    buttons.current.get(id)?.scrollIntoView({ block: "nearest" });
  }
  return <div className="adm-inbox-desktop inbox-desk">
    <div className="inbox-index">
      <div className="inbox-index-caption">Обращения <span><kbd>J</kbd> <kbd>K</kbd></span></div>
      <ul aria-label="Список обращений">
        {items.map(({message: m, name}, i) => <li key={m.id}>
          <button type="button" aria-pressed={m.id === active.message.id}
            ref={node => { if (node) buttons.current.set(m.id, node); else buttons.current.delete(m.id); }}
            onClick={() => select(items[i])}
            onKeyDown={e => {
              if (e.metaKey || e.altKey || e.ctrlKey || e.nativeEvent.isComposing) return;
              const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 :
                e.key === "ArrowDown" || e.code === "KeyJ" ? i + 1 :
                e.key === "ArrowUp" || e.code === "KeyK" ? i - 1 : null;
              if (next === null) return;
              e.preventDefault();
              if (items[next]) select(items[next]);
            }}>
            <span className="inbox-meta"><strong>{name}</strong><time dateTime={m.submitted_at}>{day(m.submitted_at)}</time></span>
            <span className="inbox-excerpt" data-layout-ok="Полный текст рядом с выбранной строкой">{m.body}</span>
            <span className="inbox-state" data-state={m.status}>{inboxStates[m.status]}{m.tag && " · " + m.tag}</span>
          </button>
        </li>)}
      </ul>
    </div>
    <div className="inbox-detail">
      {items.filter(item => item === active || visited.has(item.message.id)).map(({ message: m, name, reply }) =>
        <section key={m.id} hidden={m.id !== active.message.id} aria-label={"Обращение от " + name}>
          <div className="inbox-meta"><h3>{name}</h3><Tag tone={m.status === "new" ? "accent" : "neutral"}>{inboxStates[m.status]}</Tag></div>
          <p className="small muted">{day(m.submitted_at)}</p>
          <p className="admin-text inbox-content">{m.body}</p>
          <div className="inbox-form">{reply}</div>
        </section>)}
    </div>
  </div>;
}
