"use client";

import Link from "next/link";
import { useMemo, useState, type ReactNode } from "react";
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

export function DataTable<T>({ rows, rowKey, columns, sets, search, href, card, label, noun = ["строка", "строки", "строк"], onSaveSet, empty, pageSize = 25, bulk, compactSelection = false, placeholder = "Имя, кабинет, почта или город", visibleSets = 6 }: {
  rows: T[]; rowKey: (row: T) => string; columns: DtColumn<T>[];
  /** Первый набор — «Все». */ sets: DtSet<T>[];
  /** Текст, по которому ищет поле поиска. */ search?: (row: T) => string;
  href?: (row: T) => string;
  /** Вид строки на телефоне. */ card: (row: T) => { title: ReactNode; sub: ReactNode; end?: ReactNode; facts?: ReactNode[]; selectionLabel?: string };
  label: string; noun?: [string, string, string];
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
  const counts = useMemo(() => Object.fromEntries(sets.map(item => [item.key, rows.filter(item.test).length])), [rows, sets]);
  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    let list = rows.filter(row => (active ? active.test(row) : true) && (!needle || (search?.(row) ?? "").toLowerCase().includes(needle)));
    const column = sort && columns.find(item => item.key === sort.key);
    if (column?.sort) {
      const value = column.sort;
      list = [...list].sort((a, b) => {
        const x = value(a), y = value(b);
        const order = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "ru");
        return sort!.dir === "asc" ? order : -order;
      });
    }
    return list;
  }, [rows, active, query, search, sort, columns]);
  const pick = (item: DtSet<T>) => { setSetKey(item.key); setLimit(pageSize); if (item.sort) setSort(item.sort); };
  const toggleSort = (key: string) => setSort(prev => prev?.key === key ? { key, dir: prev.dir === "asc" ? "desc" : "asc" } : { key, dir: "desc" });
  const word = (n: number) => { const a = n % 10, b = n % 100; return a === 1 && b !== 11 ? noun[0] : a >= 2 && a <= 4 && (b < 12 || b > 14) ? noun[1] : noun[2]; };
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(() => new Set());
  const pickedRows = rows.filter(row => picked.has(rowKey(row)));
  const flip = (key: string) => setPicked(prev => { const next = new Set(prev); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const page = shown.slice(0, limit);
  const allPicked = page.length > 0 && page.every(row => picked.has(rowKey(row)));
  const flipAll = () => setPicked(prev => { const next = new Set(prev); page.forEach(row => allPicked ? next.delete(rowKey(row)) : next.add(rowKey(row))); return next; });
  const pick1 = (row: T, title: string) => <input type="checkbox" className="dt-check" checked={picked.has(rowKey(row))} onChange={() => flip(rowKey(row))} aria-label={`Выбрать: ${title}`} />;
  // На виду — первые шесть наборов и выбранный; остальные под «Ещё», чтобы фильтры не шли в два ряда.
  const chip = (item: DtSet<T>) => <button key={item.key} type="button" className="chip" aria-pressed={item.key === active?.key} onClick={() => pick(item)}>
    {item.saved && <Icon name="check" />}{item.label}<span className="count">{counts[item.key]}</span>
  </button>;
  const mainSets = sets.filter((item, index) => index < visibleSets || item.key === active?.key);
  const moreSets = sets.filter(item => !mainSets.includes(item));
  const changed = query.trim() !== "" || (sort && (sort.key !== active?.sort?.key || sort.dir !== active?.sort?.dir));

  return <div className="dt" data-compact-selection={bulk && compactSelection ? (selecting ? "on" : "off") : undefined}>
    <div className="dt-tools">
      {search && <label className="dt-search"><Icon name="search" /><span className="visually-hidden">Поиск</span>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder={placeholder} /></label>}
      {bulk && compactSelection && !selecting && shown.length > 0 &&
        <button type="button" className="btn btn-ghost dt-select-start" onClick={() => setSelecting(true)}>Выбрать</button>}
      <div className="dt-sets" role="group" aria-label="Наборы">
        {mainSets.map(chip)}
        {moreSets.length > 0 && <details className="dt-more-sets">
          <summary className="chip">Ещё · {moreSets.length}<Icon name="chevron-down" /></summary>
          <div className="dt-more-panel">{moreSets.map(chip)}</div>
        </details>}
        {onSaveSet && changed && <button type="button" className="btn btn-ghost btn-sm dt-sets-save" onClick={() => onSaveSet({ filter: active.key, sort, query })}>
          <Icon name="plus" />Сохранить набор</button>}
      </div>
    </div>
    {bulk && compactSelection && selecting && <button type="button" className="btn btn-ghost dt-select-stop" onClick={() => {
      setSelecting(false);
      setPicked(new Set());
    }}>Закончить выбор</button>}
    {bulk && pickedRows.length > 0
      ? <div className="dt-bulk" role="region" aria-label="Действия с выбранными"><b>Выбрано {pickedRows.length}</b><div className="row">{bulk(pickedRows, () => setPicked(new Set()))}</div>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPicked(new Set())}>Снять выбор</button></div>
      : <p className="dt-meta" aria-live="polite"><span>{shown.length} {word(shown.length)}{query.trim() ? ` по запросу «${query.trim()}»` : ""}</span></p>}
    {shown.length === 0 ? empty : <div className="dt-frame">
      <div className="dt-table">
        <table aria-label={label}>
          <thead><tr>{bulk && <th scope="col" className="dt-pick"><input type="checkbox" className="dt-check" checked={allPicked} onChange={flipAll} aria-label="Выбрать все на странице" /></th>}{columns.map(column => {
            const sorted = sort?.key === column.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined;
            return <th key={column.key} scope="col" data-num={column.num ? "" : undefined} aria-sort={sorted}>
              {column.sort ? <button type="button" onClick={() => toggleSort(column.key)}>{column.label}
                <Icon name={sorted === "ascending" ? "sort-up" : sorted === "descending" ? "sort-down" : "sort"} /></button> : column.label}
            </th>;
          })}</tr></thead>
          <tbody>{page.map(row => <tr key={rowKey(row)} data-picked={picked.has(rowKey(row)) ? "" : undefined}>
            {bulk && <td className="dt-pick">{pick1(row, String(search?.(row) ?? rowKey(row)).split(" ").slice(0, 3).join(" "))}</td>}
            {columns.map((column, index) => <td key={column.key} data-num={column.num ? "" : undefined} data-main={index === 0 ? "" : undefined}>
              {index === 0 && href ? <Link className="dt-link" href={href(row)} prefetch={false}>{column.cell(row)}</Link> : column.cell(row)}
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
          return <li key={rowKey(row)} data-pick={bulk ? "" : undefined}>{bulk && pick1(row, view.selectionLabel ?? (typeof view.title === "string" ? view.title : rowKey(row)))}{href ? <Link className="dt-card" href={href(row)} prefetch={false}>{body}</Link> : <div className="dt-card">{body}</div>}</li>;
        })}
      </ul>
    </div>}
    {shown.length > limit && <button type="button" className="btn btn-ghost dt-more" onClick={() => setLimit(limit + pageSize)}>
      Показать ещё {Math.min(pageSize, shown.length - limit)} из {shown.length - limit}</button>}
  </div>;
}
