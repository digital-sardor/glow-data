"use client";

import { useEffect, useState } from "react";
import { Icon, Input, Sheet, type IconName } from "../../components/ui";
import { useCan } from "../tier/client";
import type { SearchResult } from "./search-data";
import { searchCabinet } from "./start-actions";
import "./growth.css";

const openEvent = "glow:growth-search";
const actions: { name: string; href: string; icon: IconName; expense?: boolean }[] = [
  { name: "Записать", href: "/cabinet#quick-appointment", icon: "today" },
  { name: "Новый клиент", href: "/cabinet/clients#new-client", icon: "clients" },
  { name: "Приход", href: "/cabinet/stock?receive=#receive", icon: "stock" },
  { name: "Расход", href: "/cabinet/settings#add-expense", icon: "finance", expense: true },
];
const groups: { kind: SearchResult["kind"]; title: string; icon: IconName }[] = [
  { kind: "client", title: "Клиенты", icon: "clients" },
  { kind: "appointment", title: "Записи", icon: "today" },
  { kind: "service", title: "Услуги", icon: "plan" },
  { kind: "stock", title: "Препараты", icon: "stock" },
];

export function GrowthSearchButton() {
  const enabled = useCan("growthStart");
  if (!enabled) return null;
  return <button type="button" className="icon-btn growth-search-trigger" aria-label="Поиск по кабинету"
    aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K"
    onClick={() => window.dispatchEvent(new Event(openEvent))}><Icon name="search" /></button>;
}

export function GrowthTools() {
  const enabled = useCan("growthStart");
  const expenses = useCan("expenses");
  const services = useCan("services");
  const [open, setOpen] = useState(false);
  const [keyboard, setKeyboard] = useState(false);
  const [query, setQuery] = useState("");
  const [reply, setReply] = useState<{ term: string; matches: SearchResult[]; failed?: boolean } | null>(null);
  const term = query.trim();
  const current = reply?.term === term ? reply : null;
  const matches = (current?.matches ?? []).filter(item => item.kind !== "service" || services);

  function close() {
    setOpen(false);
    setQuery("");
    setReply(null);
  }

  useEffect(() => {
    if (!enabled) return;
    const show = () => {
      if (document.querySelector('[aria-modal="true"]')) return;
      setKeyboard(false);
      setOpen(true);
    };
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !event.altKey && !event.shiftKey &&
        !event.isComposing && !document.querySelector('[aria-modal="true"]')) {
        event.preventDefault();
        setKeyboard(true);
        setOpen(true);
      }
    };
    window.addEventListener(openEvent, show);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener(openEvent, show);
      window.removeEventListener("keydown", shortcut);
    };
  }, [enabled]);

  useEffect(() => {
    if (!open || !enabled || term.length < 2) return;
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const result = await searchCabinet(term);
        if (active) setReply({ term, matches: result });
      } catch {
        if (active) setReply({ term, matches: [], failed: true });
      }
    }, 180);
    return () => { active = false; window.clearTimeout(timer); };
  }, [open, enabled, term]);

  if (!enabled) return null;
  return <Sheet open={open} onClose={close} title="Поиск по кабинету">
    <div className="stack growth-search">
      <Input label="Имя, телефон, услуга или препарат" type="search" data-autofocus={keyboard ? "" : undefined} maxLength={100} autoComplete="off"
        value={query} onChange={event => setQuery(event.target.value)} />
      {term.length < 2 ? <ul className="list" aria-label="Быстрые действия">
        {actions.filter(item => !item.expense || expenses).map(item => <li key={item.href}>
          <a tabIndex={0} className="lrow" href={item.href} onClick={close}>
            <Icon name={item.icon} /><span className="lrow-main">{item.name}</span><Icon name="chevron-right" />
          </a>
        </li>)}
      </ul> : <>
        <p className="small muted" role="status">
          {!current ? "Идёт поиск…" : current.failed ? "Не удалось найти. Измените запрос и попробуйте ещё раз."
            : matches.length ? `Найдено: ${matches.length}` : "Совпадений нет"}
        </p>
        {groups.map(group => {
          const items = matches.filter(match => match.kind === group.kind);
          return items.length ? <section key={group.kind} className="growth-result-group">
            <h3>{group.title}</h3>
            <ul className="list">
              {items.map(item => <li key={item.id}><a tabIndex={0} className="lrow" href={item.href} onClick={close}>
                <Icon name={group.icon} />
                <span className="lrow-main"><b>{item.name}</b>{item.note && <small className="lrow-sub">{item.note}</small>}</span>
                <Icon name="chevron-right" />
              </a></li>)}
            </ul>
          </section> : null;
        })}
      </>}
    </div>
  </Sheet>;
}
