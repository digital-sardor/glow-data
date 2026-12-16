"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from ".";
import "./admin.css";

/* UI kit v9 · таблица данных панели: поиск, фильтры-наборы с числом строк, сортировка по столбцу, «Сохранить набор».
   На ноутбуке — таблица, на телефоне — строки-карточки: главное слева, статус справа, счётчики строкой ниже.
   Набор = фильтр + сортировка. Сохранённые наборы хранит вызывающий (onSaveSet); здесь — только вид. */

export type DtColumn<T> = {
  key: string; label: string;
  cell: (row: T) => ReactNode;
  /** Значение для сортировки; без него столбец не сортируется. */ sort?: (row: T) => number | string;
  num?: boolean;
};
export type DtSet<T> = { key: string; label: string; test: (row: T) => boolean; sort?: { key: string; dir: "asc" | "desc" }; saved?: boolean };

export function DataTable<T>({ rows, rowKey, columns, sets, search, href, card, label, mode, noun = ["строка", "строки", "строк"], onSetChange, onSaveSet, empty, pageSize = 25, bulk, compactSelection = false, placeholder = "Имя, кабинет, почта или город", visibleSets = 6 }: {
  rows: T[]; rowKey: (row: T) => string; columns: DtColumn<T>[];
  /** Первый набор — «Все». */ sets: DtSet<T>[];
  /** Текст, по которому ищет поле поиска. */ search?: (row: T) => string;
  href?: (row: T, activeKey: string) => string;
  /** Вид строки на телефоне. */ card: (row: T) => { title: ReactNode; sub: ReactNode; end?: ReactNode; facts?: ReactNode[]; selectionLabel?: string };
  mode?: ReactNode; label: string; noun?: [string, string, string];
  onSetChange?: (key: string) => void;
  onSaveSet?: (set: { filter: string; sort: { key: string; dir: "asc" | "desc" } | null; query: string }) => void;
  empty?: ReactNode;
  /** Сколько строк показать сразу; остальные — кнопкой «Показать ещё» (длинный список не превращается в ленту). */ pageSize?: number;
  /** Действия над несколькими строками: появляется столбец выбора и полоса действий над таблицей. */
  bulk?: (picked: T[], clear: () => void) => ReactNode;
  compactSelection?: boolean;
  placeholder?: string;
  /** Сколько наборов видно сразу; остальные — под «Ещё». */ visibleSets?: number;
}) {
  const [setKey, setSetKey] = useState(sets[0]?.key);
  const [query, setQuery] = useState("");
  const active = sets.find(item => item.key === setKey) ?? sets[0];
  const [limit, setLimit] = useState(pageSize);
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(active?.sort ?? null);
  const searchInput = useRef<HTMLInputElement>(null);
  const directory = useRef<HTMLDivElement>(null);
  useEffect(()=>{
    function find(event:KeyboardEvent){
      const input=searchInput.current;
      if(event.key!=="/" || event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.altKey ||
         !input?.getClientRects().length || document.querySelector('[role="dialog"][aria-modal="true"]') ||
         (event.target instanceof Element && event.target.closest("input,textarea,select,[contenteditable]")))return;
      event.preventDefault();
      input.focus();
      input.select();
    }
    document.addEventListener("keydown",find);
    return ()=>document.removeEventListener("keydown",find);
  },[]);
  function moveToRow(event:import("react").KeyboardEvent<HTMLDivElement>){
    if(event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.nativeEvent.isComposing)return;
    if(event.key!=="ArrowDown"&&event.key!=="ArrowUp")return;
    const target=event.target;
    if(target!==searchInput.current && !(target instanceof Element && target.matches("a.dt-link,a.dt-card")))return;
    const links=Array.from(directory.current?.querySelectorAll<HTMLAnchorElement>("a.dt-link,a.dt-card")??[])
      .filter(a=>a.getClientRects().length);
    if(!links.length)return;
    const i=links.indexOf(target as HTMLAnchorElement);
    event.preventDefault();
    if(event.key==="ArrowUp" && i===0){searchInput.current?.focus();return}
    const link=i<0 ? (event.key==="ArrowDown"?links[0]:links.at(-1)) : links[i+(event.key==="ArrowDown"?1:-1)];
    link?.focus({preventScroll:true});
    link?.scrollIntoView({block:"nearest",inline:"nearest"});
  }
  function changeQuery(value: string) {
    setQuery(value);
    setLimit(pageSize);
    setPicked(new Set());
  }
  function clearSearch() {
    changeQuery("");
    searchInput.current?.focus();
  }
  const menu = useRef<HTMLDetailsElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const media = matchMedia("(max-width: 640px)");
    const sync = () => setCompact(media.matches);
    sync();
    // Наборы раскрываются в потоке. Нельзя сворачивать их на pointerdown:
    // строка под указателем сместится до события click.
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  const searchIndex = useMemo(() => search ? rows.map(row => search(row).toLowerCase()) : [], [rows, search]);
  const matching = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return needle ? rows.filter((_, i) => searchIndex[i]?.includes(needle)) : rows;
  }, [rows, query, searchIndex]);
  const counts = useMemo(() => Object.fromEntries(sets.map(item => [item.key, matching.reduce((count, row) => count + (item.test(row) ? 1 : 0), 0)])), [matching, sets]);
  const shown = useMemo(() => {
    const list = matching.filter(row => !active || active.test(row));
    const column = sort && columns.find(item => item.key === sort.key);
    if (column?.sort) {
      const value = column.sort;
      list.sort((a, b) => {
        const x = value(a), y = value(b);
        const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "ru");
        return sort!.dir === "asc" ? order : -order;
      });
    }
    return list;
  }, [matching, active, sort, columns]);
  const pick = (item: DtSet<T>) => {
    if (item.key !== active?.key) setPicked(new Set());
    setSetKey(item.key);
    if (item.key !== active?.key) onSetChange?.(item.key);
    setLimit(pageSize);
    setSort(item.sort ?? null);
    if (menu.current?.open) {
      menu.current.open = false;
      menu.current.querySelector("summary")?.focus();
    }
  };
  const toggleSort = (key: string) => setSort(prev => prev?.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" });
  const word = (n: number) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? noun[0] : a >= 2 && a <= 4 && (b < 12 || b > 14) ? noun[1] : noun[2]; };
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const pickedRows = shown.filter(row => picked.has(rowKey(row)));
  const flip = (key: string) => setPicked(prev => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const page = shown.slice(0, limit);
  const allPicked = page.length > 0 && page.every(row => picked.has(rowKey(row)));
  const flipAll = () => setPicked(prev => { const next = new Set(prev); page.forEach(row => allPicked ? next.delete(rowKey(row)) : next.add(rowKey(row))); return next; });
  const pick1 = (row: T, title: string) => <input type="checkbox" className="dt-check" checked={picked.has(rowKey(row))} onChange={() => flip(rowKey(row))} aria-label={`Выбрать: ${title}`} />;
  // На телефоне оставляем два первых набора. Выбранный всегда виден.
  const chip = (item: DtSet<T>) => <button key={item.key} type="button" className="chip" aria-pressed={item.key === active?.key} onClick={() => pick(item)}>
    {item.saved && <Icon name="check" />}{item.label}<span className="count">{counts[item.key]}</span>
  </button>;
  const mainSets = sets.filter((item, index) => index < (compact ? 2 : visibleSets) || item.key === active?.key);
  const moreSets = sets.filter(item => !mainSets.includes(item));
  const changed = query.trim() !== "" || (sort && (sort.key !== active?.sort?.key || sort.dir !== active?.sort?.dir));

  return <div className="dt" ref={directory} onKeyDown={moveToRow} data-compact-selection={bulk && compactSelection ? (selecting ? "on" : "off") : undefined}>
    <div className="dt-tools">
      {mode}
      {search && <div className="dt-search">
        <Icon name="search" />
        <input ref={searchInput} type="search" aria-label="Поиск" aria-keyshortcuts="/" value={query}
          onChange={event => changeQuery(event.target.value)} placeholder={placeholder}
          onKeyDown={event => {
            if (event.key !== "Escape" || !query || event.nativeEvent.isComposing) return;
            event.preventDefault();
            event.stopPropagation();
            clearSearch();
          }} />
        {!query && <kbd className="dt-key" aria-hidden="true">/</kbd>}
        {query && <button type="button" className="dt-clear" aria-label="Очистить поиск" onClick={clearSearch}>
          <Icon name="close" />
        </button>}
      </div>}
      {bulk && compactSelection && (selecting || rows.length > 0) &&
        <button type="button" className="btn btn-ghost dt-select-toggle" disabled={!selecting && !shown.length} onClick={() => {
          if (selecting) setPicked(new Set());
          setSelecting(!selecting);
        }}>{selecting ? "Готово" : "Выбрать"}</button>}
      <div className="dt-sets" role="group" aria-label="Наборы" onKeyDown={event => {
        if (event.key === "Escape" && menu.current?.open) {
          event.preventDefault();
          menu.current.open = false;
          menu.current.querySelector("summary")?.focus();
        }
      }}>
        {mainSets.map(chip)}
        {moreSets.length > 0 && <>
          <details className="dt-more-sets" ref={menu}>
            <summary className="chip"><span>Ещё {moreSets.length}</span><span>Свернуть</span><Icon name="chevron-down" /></summary>
          </details>
          <div className="dt-more-panel">{moreSets.map(chip)}</div>
        </>}
        {onSaveSet && changed && <button type="button" className="btn btn-ghost btn-sm dt-sets-save" onClick={() => onSaveSet({ filter: active.key, sort, query })}>
          <Icon name="plus" />Сохранить набор</button>}
      </div>
    </div>
    {bulk && pickedRows.length > 0
      ? <div className="dt-bulk" role="region" aria-label="Действия с выбранными"><b>Выбрано {pickedRows.length}</b><div className="row">{bulk(pickedRows, () => setPicked(new Set()))}</div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(new Set())}>Снять выбор</button></div>
      : <p className="dt-meta" aria-live="polite"><span>{shown.length} {word(shown.length)}{query.trim() ? ` по запросу «${query.trim()}»` : ""}</span>
          {query.trim() && !shown.length && matching.length > 0 &&
            <span>В других наборах есть совпадения. Выберите другой набор выше.</span>}
        </p>}
    {shown.length === 0 ? empty : <div className="dt-frame">
      <div className="dt-table">
        <table aria-label={label}>
          <thead><tr>{bulk && <th scope="col" className="dt-pick"><input type="checkbox" className="dt-check" checked={allPicked} ref={node => { if (node) node.indeterminate = !allPicked && page.some(row => picked.has(rowKey(row))); }} onChange={flipAll} aria-label="Выбрать все на странице" /></th>}{columns.map(column => {
            const sorted = sort?.key === column.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined;
            return <th key={column.key} scope="col" data-num={column.num ? "" : undefined} aria-sort={sorted}>
              {column.sort ? <button type="button" onClick={() => toggleSort(column.key)}>{column.label}
                <Icon name={sorted === "ascending" ? "sort-up" : sorted === "descending" ? "sort-down" : "sort"} /></button> : column.label}
            </th>;
          })}</tr></thead>
          <tbody>{page.map(row => <tr key={rowKey(row)} data-picked={picked.has(rowKey(row)) ? "" : undefined}>
            {bulk && <td className="dt-pick">{pick1(row, card(row).selectionLabel ?? search?.(row) ?? rowKey(row))}</td>}
            {columns.map((column, index) => <td key={column.key} data-num={column.num ? "" : undefined} data-main={index === 0 ? "" : undefined}>
              {index === 0 && href ? <Link className="dt-link" href={href(row, active?.key ?? "")} prefetch={false}>{column.cell(row)}</Link> : column.cell(row)}
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>
      <ul className="dt-cards" aria-label={label}>
        {page.map(row => {
          const view = card(row);
          const body = <>
            <span className="dt-card-title">{view.title}</span>
            <span className="dt-card-sub">{view.sub}</span>
            {view.end && <span className="dt-card-end">{view.end}</span>}
            {view.facts && <span className="dt-card-facts">{view.facts.map((fact, index) => <span key={index}>{fact}</span>)}</span>}
          </>;
          return <li key={rowKey(row)} data-pick={bulk ? "" : undefined}>{bulk && pick1(row, view.selectionLabel ?? (typeof view.title === "string" ? view.title : rowKey(row)))}{href ? <Link className="dt-card" href={href(row, active?.key ?? "")} prefetch={false}>{body}</Link> : <div className="dt-card">{body}</div>}</li>;
        })}
      </ul>
    </div>}
    {shown.length > limit && <button type="button" className="btn btn-ghost dt-more" onClick={() => setLimit(limit + pageSize)}>
      Показать ещё {Math.min(pageSize, shown.length - limit)} из {shown.length - limit}</button>}
  </div>;
}
