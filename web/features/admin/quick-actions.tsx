"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../components/ui";
import type { IconName } from "../../components/ui/icons";
import { paletteSearch, type PaletteHit } from "./palette-search";

type Item = { id: string; label: string; hint?: string; href: string; icon: IconName; group: "Найти" | "Кабинеты" | "Лиды" | "Разделы" | "Действия"; keys?: string };

const sections: Item[] = [
  { id: "overview", label: "Обзор", href: "/admin", icon: "today", group: "Разделы" },
  { id: "cabinets", label: "Кабинеты", href: "/admin/cabinets", icon: "laptop", group: "Разделы" },
  { id: "sales", label: "Продажи", hint: "лиды и воронка", href: "/admin/sales", icon: "tag", group: "Разделы" },
  { id: "billing", label: "Оплаты и тарифы", hint: "счета, просрочки", href: "/admin/billing", icon: "card", group: "Разделы" },
  { id: "inbox", label: "Сообщения", hint: "входящие и новости", href: "/admin/inbox", icon: "send", group: "Разделы" },
  { id: "product", label: "Продукт", hint: "функции и запросы", href: "/admin/product", icon: "bars", group: "Разделы" },
  { id: "system", label: "Система", hint: "ошибки, настройки, реквизиты", href: "/admin/system", icon: "settings", group: "Разделы" },
  { id: "log", label: "Журнал", href: "/admin/log", icon: "table", group: "Разделы" },
];
const actions: Item[] = [
  { id: "lead", label: "Новый лид", href: "/admin/sales?lead=new", icon: "plus", group: "Действия" },
  { id: "pay", label: "Внести оплату", href: "/admin/billing?new=1#payment", icon: "cash", group: "Действия" },
  { id: "pro", label: "Выдать Pro", href: "/admin/cabinets?set=grant", icon: "sparkle", group: "Действия" },
  { id: "news", label: "Новая новость", href: "/admin/inbox?view=news&edit=new", icon: "edit", group: "Действия" },
];

const norm = (text: string) => text.toLowerCase().replace(/ё/g, "е");

/** Палитра ⌘K (A-087, B-050, B-051): открывается мгновенно, ↑/↓ выбирают, Enter открывает, Esc закрывает.
 *  Поиск по данным панели — первой строкой: Enter ведёт на страницу результатов. */
export function QuickActions() {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);

  const [hits, setHits] = useState<PaletteHit[]>([]);
  // Живые результаты по мере ввода: запрос через 200 мс после последней буквы, устаревшие ответы отбрасываются.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) { setHits([]); return; }
    let live = true;
    const timer = window.setTimeout(() => { paletteSearch(q).then(found => { if (live) setHits(found); }).catch(() => { if (live) setHits([]); }); }, 200);
    return () => { live = false; window.clearTimeout(timer); };
  }, [query]);

  const items = useMemo(() => {
    const q = norm(query.trim());
    const match = (item: Item) => !q || norm(item.label + " " + (item.hint ?? "")).includes(q);
    const found: Item[] = q.length >= 2
      ? [{ id: "search", label: `Найти «${query.trim()}»`, hint: "кабинеты, лиды, оплаты", href: "/admin/search?q=" + encodeURIComponent(query.trim()), icon: "search", group: "Найти" }]
      : [];
    const live: Item[] = hits.map(hit => ({ ...hit, icon: hit.group === "Кабинеты" ? "laptop" : "tag" }));
    return [...found, ...live, ...sections.filter(match), ...actions.filter(match)];
  }, [query, hits]);

  function open() {
    if (!dialog.current || dialog.current.open) return;
    setQuery(""); setActive(0);
    dialog.current.showModal();
    input.current?.focus();
  }
  function close() { dialog.current?.close(); }
  function go(item: Item | undefined) {
    if (!item) return;
    close();
    router.push(item.href);
  }

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (dialog.current?.open) close(); else open();
      }
    }
    // «Найти» в колонке разделов и в верхней полосе телефона (AdminShell search) открывают это же окно.
    function trigger(event: MouseEvent) {
      if ((event.target as Element | null)?.closest?.("[data-adm-search]")) open();
    }
    document.addEventListener("keydown", shortcut);
    document.addEventListener("click", trigger);
    return () => { document.removeEventListener("keydown", shortcut); document.removeEventListener("click", trigger); };
  }, []);

  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => {
    list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  function keys(event: React.KeyboardEvent) {
    if (event.key === "ArrowDown") { event.preventDefault(); setActive(i => Math.min(items.length - 1, i + 1)); }
    else if (event.key === "ArrowUp") { event.preventDefault(); setActive(i => Math.max(0, i - 1)); }
    else if (event.key === "Home") { event.preventDefault(); setActive(0); }
    else if (event.key === "End") { event.preventDefault(); setActive(items.length - 1); }
    else if (event.key === "Enter") { event.preventDefault(); go(items[active]); }
  }

  let lastGroup = "";
  return <dialog className="adm-search adm-palette" ref={dialog} aria-label="Поиск и действия" onClick={event => {
    if (event.target === event.currentTarget) close();
  }}>
    <div className="palette-field">
      <Icon name="search" />
      <input ref={input} type="search" value={query} onChange={event => setQuery(event.target.value)} onKeyDown={keys}
        placeholder="Кабинет, лид, оплата или раздел" aria-label="Кабинет, лид, оплата или раздел" maxLength={120}
        role="combobox" aria-expanded="true" aria-controls="palette-list" aria-activedescendant={items[active] ? "palette-" + items[active].id : undefined}
        autoComplete="off" spellCheck={false} />
      <kbd className="kbd">Esc</kbd>
    </div>
    <ul className="palette-list" id="palette-list" role="listbox" ref={list} aria-label="Результаты">
      {items.length === 0 && <li className="palette-empty">Ничего не нашлось. Введите хотя бы две буквы, чтобы искать по кабинетам и лидам.</li>}
      {items.map((item, index) => {
        const head = item.group !== lastGroup ? item.group : null;
        lastGroup = item.group;
        return <li key={item.id} role="presentation">
          {head && <div className="palette-group" role="presentation">{head}</div>}
          <a id={"palette-" + item.id} role="option" aria-selected={index === active} data-index={index} href={item.href}
            className="palette-item" onMouseMove={() => setActive(index)}
            onClick={event => { event.preventDefault(); go(item); }}>
            <Icon name={item.icon} />
            <span className="palette-label">{item.label}{item.hint && <small>{item.hint}</small>}</span>
            {index === active && <kbd className="kbd" aria-hidden="true">↵</kbd>}
          </a>
        </li>;
      })}
    </ul>
    <p className="palette-foot"><span><kbd className="kbd">↑</kbd><kbd className="kbd">↓</kbd> выбрать</span><span><kbd className="kbd">↵</kbd> открыть</span><span><kbd className="kbd">⌘K</kbd> закрыть</span></p>
  </dialog>;
}
