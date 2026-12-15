"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { Icon, Input, Sheet, type IconName } from "../../components/ui";
import { useCan } from "../tier/client";
import type { SearchResult } from "./search-data";
import { searchCabinet } from "./start-actions";
import "./growth.css";

const actions: { name: string; href: string; icon: IconName; expense?: boolean }[] = [
  { name: "Записать", href: "/cabinet#quick-appointment", icon: "today" },
  { name: "Новый клиент", href: "/cabinet/clients#new-client", icon: "clients" },
  { name: "Приход", href: "/cabinet/stock?receive=#receive", icon: "stock" },
  { name: "Расход", href: "/cabinet/settings#add-expense", icon: "finance", expense: true },
];
const sections: { name: string; href: string; icon: IconName; services?: boolean }[] = [
  { name: "Сегодня", href: "/cabinet", icon: "today" },
  { name: "Клиенты", href: "/cabinet/clients", icon: "clients" },
  { name: "Препараты", href: "/cabinet/stock", icon: "stock" },
  { name: "Финансы", href: "/cabinet/finances", icon: "finance" },
  { name: "Аналитика", href: "/cabinet/analytics", icon: "bars" },
  { name: "Услуги", href: "/cabinet/settings/services", icon: "plan", services: true },
  { name: "Настройки", href: "/cabinet/settings", icon: "settings" },
];
const groups: { kind: SearchResult["kind"]; title: string; icon: IconName }[] = [
  { kind: "client", title: "Клиенты", icon: "clients" },
  { kind: "appointment", title: "Записи", icon: "today" },
  { kind: "service", title: "Услуги", icon: "plan" },
  { kind: "stock", title: "Препараты", icon: "stock" },
];

function SearchLinks({ title, entries, close }: {
  title: string; entries: { name: string; href: string; icon: IconName }[]; close: () => void;
}) {
  if (!entries.length) return null;
  return <section className="growth-result-group">
    <h3>{title}</h3>
    <ul className="list">
      {entries.map(item => <li key={item.href}>
        <a tabIndex={0} className="lrow" href={item.href} onClick={close}>
          <Icon name={item.icon} /><span className="lrow-main">{item.name}</span><Icon name="chevron-right" />
        </a>
      </li>)}
    </ul>
  </section>;
}

export default function SearchDialog({ keyboard, onClose }: { keyboard: boolean; onClose: () => void }) {
  const expenses = useCan("expenses");
  const services = useCan("services");
  const retention = useCan("retention");
  const schedule = useCan("schedule");
  const growth = useCan("growthTools");
  const [query, setQuery] = useState("");
  const [reply, setReply] = useState<{ term: string; matches: SearchResult[]; failed?: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const term = query.trim();
  const current = reply?.term === term ? reply : null;
  const matches = current?.matches ?? [];
  const normalized = term.toLocaleLowerCase("ru");
  const extra = [
    {name:"Импорт клиентов",href:"/cabinet/growth/import",icon:"clients" as const},
    ...(schedule ? [{name:"Открыть неделю",href:"/cabinet?view=week",icon:"today" as const}] : []),
    ...(growth ? [{name:"Архив клиентов",href:"/cabinet/growth/archive",icon:"clients" as const}] : []),
    ...(retention ? [{name:"Кому пора написать",href:"/cabinet/retention",icon:"send" as const}] : []),
  ];
  const quick = [...actions,...extra.map(item=>({...item,expense:false}))].filter(item => (!item.expense || expenses) && (term.length < 2 || item.name.toLocaleLowerCase("ru").includes(normalized)));
  const pages = term.length >= 2 ? sections.filter(item => (!item.services || services) && item.name.toLocaleLowerCase("ru").includes(normalized)) : [];
  const resultCount = matches.length + quick.length + pages.length;

  function close() {
    onClose();
    setQuery("");
    setReply(null);
  }

  useEffect(() => {
    if (term.length < 2) return;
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
  }, [term, attempt]);

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.nativeEvent.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
    const root = event.currentTarget;
    const target = event.target as HTMLElement;
    const field = root.querySelector<HTMLInputElement>('input[type="search"]');
    const links = [...root.querySelectorAll<HTMLAnchorElement>("a.lrow")];
    if(event.key==="Escape" && query){ event.preventDefault();event.stopPropagation();setQuery("");setReply(null);field?.focus();return; }
    if (event.key === "Enter" && field === target && term.length >= 2 && links.length) {
      event.preventDefault();
      links[0].click();
      return;
    }
    if (!["ArrowDown","ArrowUp"].includes(event.key) || !links.length) return;
    const index = links.indexOf(target as HTMLAnchorElement);
    if (target !== field && index < 0) return;
    event.preventDefault();
    if (event.key === "ArrowUp" && index === 0) { field?.focus(); return; }
    const next = event.key === "ArrowUp" ? (index === -1 ? links.length - 1 : index - 1) : (index + 1) % links.length;
    links[next].focus({ preventScroll: true });
    links[next].scrollIntoView({block: "nearest"});
  }

  return <Sheet open onClose={close} title="Поиск по кабинету">
    <div className="stack growth-search" onKeyDown={keys}>
      <Input label="Клиент, запись, услуга или раздел" type="search" data-autofocus="" maxLength={100} autoComplete="off"
        value={query} onChange={event => setQuery(event.target.value)} />
      {keyboard && <div className="search-keys" aria-hidden="true"><kbd>↑</kbd><kbd>↓</kbd> Выбрать <kbd>Enter</kbd> Открыть <kbd>Esc</kbd> Закрыть</div>}
      <SearchLinks title="Быстрые действия" entries={quick} close={close} />
      <SearchLinks title="Разделы" entries={pages} close={close} />
      {term.length >= 2 && <>
        <p className="small muted" role="status">
          {!current ? "Идёт поиск…" : current.failed ? "Не удалось проверить данные кабинета."
            : resultCount ? `Найдено: ${resultCount}` : "Совпадений нет"}
        </p>
        {current?.failed && <button type="button" className="btn btn-sm" onClick={() => { setReply(null); setAttempt(n => n + 1); }}>Повторить поиск</button>}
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
