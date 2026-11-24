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

export function DataTable<T>({ rows, rowKey, columns, sets, search, href, card, label, noun = ["строка", "строки", "строк"], onSaveSet, empty, pageSize = 25 }: {
  rows: T[]; rowKey: (row: T) => string; columns: DtColumn<T>[];
  /** Первый набор — «Все». */ sets: DtSet<T>[];
  /** Текст, по которому ищет поле поиска. */ search?: (row: T) => string;
  href?: (row: T) => string;
  /** Вид строки на телефоне. */ card: (row: T) => { title: ReactNode; sub: ReactNode; end?: ReactNode; facts?: ReactNode[] };
  label: string; noun?: [string, string, string];
  onSaveSet?: (set: { filter: string; sort: { key: string; dir: "asc" | "desc" } | null; query: string }) => void;
  empty?: ReactNode;
  /** Сколько строк показать сразу; остальные — кнопкой «Показать ещё» (длинный список не превращается в ленту). */ pageSize?: number;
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
  const changed = query.trim() !== "" || (sort && (sort.key !== active?.sort?.key || sort.dir !== active?.sort?.dir));

  return <div className="dt">
    <div className="dt-tools">
      {search && <label className="dt-search"><Icon name="search" /><span className="visually-hidden">Поиск</span>
        <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Имя, кабинет, почта или город" /></label>}
      <div className="dt-sets" role="group" aria-label="Наборы">
        {sets.map(item => <button key={item.key} type="button" className="chip" aria-pressed={item.key === active?.key} onClick={() => pick(item)}>
          {item.saved && <Icon name="check" />}{item.label}<span className="count">{counts[item.key]}</span>
        </button>)}
        {onSaveSet && changed && <button type="button" className="btn btn-ghost btn-sm dt-sets-save" onClick={() => onSaveSet({ filter: active.key, sort, query })}>
          <Icon name="plus" />Сохранить набор</button>}
      </div>
    </div>
    <p className="dt-meta" aria-live="polite"><span>{shown.length} {word(shown.length)}{query.trim() ? ` по запросу «${query.trim()}»` : ""}</span></p>
    {shown.length === 0 ? empty : <div className="dt-frame">
      <div className="dt-table">
        <table aria-label={label}>
          <thead><tr>{columns.map(column => {
            const sorted = sort?.key === column.key ? (sort.dir === "asc" ? "ascending" : "descending") : undefined;
            return <th key={column.key} scope="col" data-num={column.num ? "" : undefined} aria-sort={sorted}>
              {column.sort ? <button type="button" onClick={() => toggleSort(column.key)}>{column.label}
                <Icon name={sorted === "ascending" ? "sort-up" : sorted === "descending" ? "sort-down" : "sort"} /></button> : column.label}
            </th>;
          })}</tr></thead>
          <tbody>{shown.slice(0, limit).map(row => <tr key={rowKey(row)}>
            {columns.map((column, index) => <td key={column.key} data-num={column.num ? "" : undefined}>
              {index === 0 && href ? <Link href={href(row)} prefetch={false}>{column.cell(row)}</Link> : column.cell(row)}
            </td>)}
          </tr>)}</tbody>
        </table>
      </div>
      <ul className="dt-cards" aria-label={label}>
        {shown.slice(0, limit).map(row => {
          const view = card(row);
          const body = <>
            <span className="dt-card-title">{view.title}</span>
            <span className="dt-card-sub">{view.sub}</span>
            {view.end && <span className="dt-card-end">{view.end}</span>}
            {view.facts && <span className="dt-card-facts">{view.facts.map((fact, index) => <span key={index}>{fact}</span>)}</span>}
          </>;
          return <li key={rowKey(row)}>{href ? <Link className="dt-card" href={href(row)} prefetch={false}>{body}</Link> : <div className="dt-card">{body}</div>}</li>;
        })}
      </ul>
    </div>}
    {shown.length > limit && <button type="button" className="btn btn-ghost dt-more" onClick={() => setLimit(limit + pageSize)}>
      Показать ещё {Math.min(pageSize, shown.length - limit)} из {shown.length - limit}</button>}
  </div>;
}
