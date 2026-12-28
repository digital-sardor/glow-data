"use client";

import "./analytics.css";
import {Icon} from "../ui";
import type {MonthRow} from "../../lib/analytics";
import { ColumnStack } from "../ui/column-stack";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { Legend, monotonePath } from "../ui/charts";
import { shareLabels } from "../../lib/report-series";
import { fullNumber } from "../../lib/money-format";

/* Графики «Аналитики» (D-035, книга v7, глава «Графики»): столбики — обычные, составные и 100 %, линия поверх столбиков
   (плавная, D-023), теплокарта. У каждого — вид «Таблица», подсказка по наведению, касанию и стрелкам с клавиатуры.
   Числа приходят готовыми с сервера; здесь только рисование. */

export type Unit = "count" | "sum" | "pct";

const fmt = (value: number, unit: Unit) => unit === "pct" ? `${Math.round(value)} %`
  : unit === "sum" ? `${fullNumber(value)} сум` : fullNumber(value);
const axis = (value: number, unit: Unit) => unit === "pct" ? `${Math.round(value)} %`
  : unit === "sum" ? (value >= 1_000_000 ? (value / 1_000_000).toLocaleString("ru-RU", { maximumFractionDigits: 1 }) + " млн"
    : value >= 1_000 ? Math.round(value / 1_000) + " тыс" : String(value)) : value.toLocaleString("ru-RU");

function niceMax(value: number) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find(item => item * power >= value / 4)! * power;
  return Math.ceil(value / step) * step;
}

function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(240, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Одна открытая подсказка на странице; касание мимо графика её закрывает. */
function useHover(stage: React.RefObject<HTMLDivElement | null>) {
  const id = useId();
  const [hover, setHover] = useState<number | null>(null);
  const visible = hover !== null;
  useEffect(() => {
    if (!visible) return;
    const outside = (event: Event) => { if (!stage.current?.contains(event.target as Node)) setHover(null); };
    const other = (event: Event) => { if ((event as CustomEvent<string>).detail !== id) setHover(null); };
    document.addEventListener("pointerdown", outside);
    window.addEventListener("glow-tip", other);
    return () => { document.removeEventListener("pointerdown", outside); window.removeEventListener("glow-tip", other); };
  }, [visible, id, stage]);
  const set = (value: number | null) => {
    if (hover === value) return;
    if (value !== null && !visible) window.dispatchEvent(new CustomEvent("glow-tip", { detail: id }));
    setHover(value);
  };
  return [hover, set] as const;
}

const keysFor = (count: number, hover: number | null, set: (value: number | null) => void) => ({
  tabIndex: 0,
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
    const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
    if (event.key in moves) { event.preventDefault(); set(Math.min(count - 1, Math.max(0, (hover ?? (moves[event.key] > 0 ? -1 : count)) + moves[event.key]))); }
    else if (event.key === "Home") { event.preventDefault(); set(0); }
    else if (event.key === "End") { event.preventDefault(); set(count - 1); }
    else if (event.key === "Escape") set(null);
  },
  onBlur: () => set(null),
});

function Tip({ x, y, width, title, rows }: { x: number; y: number; width: number; title: string; rows: { color?: string; label: string; value: string }[] }) {
  const own = 200;
  const left = Math.max(0, Math.min(x - own / 2, width - own));
  return <div className="tip" style={{ left, top: Math.max(y - 12, 0), transform: "translateY(-100%)", minWidth: 160 }} role="status">
    <b>{title}</b>
    {rows.map(row => <div className="tip-row" key={row.label}><span>{row.color && <i style={{ background: row.color }} />}{row.label}</span><span>{row.value}</span></div>)}
  </div>;
}

/** Столбики: stack — составные, percent — 100 %, single — один ряд. Линия (line) — вторая ось справа. */
export function Columns({ selected, pick, columns, keys, unit, mode = "stack", line, height = 220, caption, mark, explainPartial = true }: {
  selected?:number; pick?:(n:number)=>void;
  columns: { label: string; full: string; values: number[]; partial?: boolean; missing?: boolean }[];
  keys: { label: string; color: string }[];
  unit: Unit; mode?: "stack" | "percent"; height?: number; caption: string; explainPartial?: boolean;
  line?: { label: string; color: string; unit: Unit; values: (number | null)[] };
  /** Подписать столбик (лучший месяц и т. п.): индекс и текст. */ mark?: { index: number; text: string } | null;
}) {
  const [ref, width] = useWidth(640);
  const [hover, setTip] = useHover(ref);
  const setHover=(value:number|null)=>{
    if (value!==null) pick?.(value);
    // The month reader already gives both exact values. Avoid covering bars with a duplicate tooltip.
    if(!pick) setTip(value);
  };
  const pad = { l: 40, r: line ? 44 : 10, t: 16, b: 26 };
  const totals = columns.map(column => column.values.reduce((all, value) => all + value, 0));
  const shown = columns.map((column, index) => mode === "percent"
    ? column.values.map(value => totals[index] ? (value / totals[index]) * 100 : 0) : column.values);
  const positive = shown.map(values => values.reduce((n, value) => n + Math.max(0, value), 0));
  const negative = shown.map(values => values.reduce((n, value) => n + Math.min(0, value), 0));
  const min = Math.min(...negative, 0) < 0 ? -niceMax(-Math.min(...negative)) : 0;
  const max = mode === "percent" ? 100 : niceMax(Math.max(1, ...positive));
  const partial = columns.some(col => col.partial);
  const formatTick = (tick: number) => (tick < 0 ? "−" : "") + axis(Math.abs(tick), mode === "percent" ? "pct" : unit);
  const plot = height - pad.t - pad.b;
  const zero = pad.t + max / (max - min) * plot;
  const y = (value: number) => (value / (max - min)) * plot;
  const integralCount = mode !== "percent" && unit === "count" && totals.every(Number.isInteger);
  const ticks = min < 0 ? [min, 0, max] : integralCount
    ? [...new Set([0, Math.ceil(max / 2), max])]
    : [0, max / 2, max];
  pad.l = Math.max(pad.l, ...ticks.map(tick => formatTick(tick).length * 7 + 10));
  const slot = (width - pad.l - pad.r) / Math.max(1, columns.length);
  const bar = Math.min(30, slot * 0.62);
  const every = Math.max(1, Math.ceil(columns.length / Math.max(3, Math.floor(width / 42))));
  const lineMax = line ? niceMax(Math.max(1, ...line.values.map(value => value ?? 0))) : 1;
  const ly = (value: number) => zero - (value / lineMax) * plot;
  const linePoints = line ? line.values.map((value, index) => value === null ? null : [pad.l + slot * index + slot / 2, ly(value)] as [number, number]) : [];
  const segments: [number, number][][] = [];
  for (const point of linePoints) { if (!point) { segments.push([]); continue; } if (!segments.length) segments.push([]); segments[segments.length - 1].push(point); }

  return <div className="chart">
    <div className="report-title">{keys.length === 1 && <i style={{ background: keys[0].color }} />}{caption}
      {selected!==undefined && columns[selected] && <strong className="month-value">{fmt(columns[selected].values[0],unit)}</strong>}
      {partial && explainPartial && <small>Светлее · часть месяца</small>}</div>
    {(keys.length > 1 || line) && <Legend items={[...keys.map(key => ({ label: key.label, color: key.color })),
      ...(line ? [{ label: line.label, color: line.color, kind: "line" as const }] : [])]} />}
    <div className="chart-stage" ref={ref} data-hover={hover !== null ? "" : undefined} {...keysFor(columns.length, selected ?? hover, setHover)}>
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={caption}
        onPointerLeave={event => event.pointerType === "mouse" && setHover(null)}>
        <g className="chart-grid">{ticks.map(tick => <line key={tick} x1={pad.l} x2={width - pad.r} y1={zero - y(tick)} y2={zero - y(tick)} />)}</g>
        <g className="chart-axis">
          {ticks.map(tick => <text key={tick} x={pad.l - 8} y={zero - y(tick) + 4} textAnchor="end">{formatTick(tick)}</text>)}
          {line && [0, 0.5, 1].map(part => <text key={part} x={width - pad.r + 6} y={zero - part * plot + 4} textAnchor="start">{axis(part * lineMax, line.unit)}</text>)}
          {columns.map((column, index) => (index % every === 0 && columns.length - 1 - index >= every) || index === columns.length - 1 ?
            <text key={index} x={pad.l + slot * index + slot / 2} y={height - 6} textAnchor="middle">{column.label}</text> : null)}
        </g>
        {columns.map((column, index) => {
          const slices = shown[index].map((value, i) => ({ height: y(value), fill: keys[i]?.color ?? "var(--s1)" }));
          const cx = pad.l + slot * index + (slot - bar) / 2;
          return <g key={index} className={column.partial ? "chart-bar is-partial" : "chart-bar"} data-active={hover === index ? "" : undefined} data-month-picked={selected===index || undefined}
            onPointerEnter={event => { if(!pick || event.pointerType==="mouse")setHover(index); }}
            onPointerDown={() => {if(!pick)setHover(index)}} onClick={() => {if(pick)setHover(index)}}>
            <rect x={pad.l + slot * index} y={pad.t} width={slot} height={plot} fill={selected===index?"var(--surface-3)":"transparent"} rx={4} />
            {column.missing && <text x={cx + bar / 2} y={zero - 6} textAnchor="middle" fill="var(--ink-3)">–</text>}
            <ColumnStack x={cx} baseline={zero} width={bar} slices={slices} index={index} />
            {negative[index] < 0 && <ColumnStack x={cx} baseline={zero} width={bar} down index={index}
              slices={slices.map(item => ({ ...item, height: -item.height }))} />}
            {mark?.index === index && hover === null && <text className="chart-last" x={cx + bar / 2} y={zero - y(mode === "percent" ? 100 : totals[index]) - 6} textAnchor="middle">{mark.text}</text>}
          </g>;
        })}
        {line && segments.filter(points => points.length > 1).map((points, index) =>
          <path key={index} className="chart-line" d={monotonePath(points)} stroke={line.color} />)}
        {line && linePoints.map((point, index) => point && (hover === index || segments.every(s => s.length < 2)) ?
          <circle key={index} className="chart-dot" cx={point[0]} cy={point[1]} r={4} fill={line.color} /> : null)}
        <line className="chart-zero" x1={pad.l} x2={width - pad.r} y1={zero} y2={zero} />
      </svg>
      {hover !== null && <Tip x={pad.l + slot * hover + slot / 2} y={zero - y(mode === "percent" ? 100 : totals[hover])} width={width} title={columns[hover].full + (columns[hover].partial ? " · неполный" : "")}
        rows={[...keys.map((key, part) => ({ label: key.label, color: key.color,
          value: columns[hover].missing ? (mode==="percent"?"Нет визитов с положительной ценой":"Нет визитов") : mode === "percent" ? `${shareLabels(columns[hover].values)[part]} % · ${fmt(columns[hover].values[part], unit)}` : fmt(columns[hover].values[part], unit) })),
          ...(keys.length > 1 && mode !== "percent" ? [{ label: "Всего", value: fmt(totals[hover], unit) }] : []),
          ...(line && line.values[hover] !== null ? [{ label: line.label, color: line.color, value: fmt(line.values[hover]!, line.unit) }] : [])]} />}
    </div>
  </div>;
}

/** Теплокарта: строки × столбцы, цвет — доля от максимума. Пустая клетка (дня нет в месяце) — прозрачная. */
export function Heat({ rows, cols, unit, caption, rowHead }: {
  rows: { label: string; full: string; values: (number | null)[] }[]; cols: string[]; unit: Unit; caption: string; rowHead: string;
}) {
  const max = Math.max(1, ...rows.flatMap(row => row.values.map(value => value ?? 0)));
  const [active, setActive] = useState<[number, number] | null>(null);
  const [cursor,setCursor]=useState("");
  const firstRow=rows.findIndex(row=>row.values.some(v=>v!==null));
  const [rr,cc]=cursor.split("-").map(Number);
  const focusAt=cursor && rows[rr]?.values[cc]!=null ? cursor :
    firstRow<0?"":firstRow+"-"+rows[firstRow].values.findIndex(v=>v!==null);
  const value = active ? rows[active[0]]?.values[active[1]] ?? null : null;
  return <figure className="heat" aria-label={caption}>
    <div className="heat-scroll">
      <div className="heat-grid" style={{ gridTemplateColumns: `minmax(44px, auto) repeat(${cols.length}, minmax(var(--heat-target, 16px), 1fr))` }}
        onPointerLeave={event => event.pointerType === "mouse" && setActive(null)}>
        <span className="heat-corner" aria-hidden="true">{rowHead}</span>
        {cols.map((col, index) => <span key={index} className="heat-col" aria-hidden="true">{col.replace(/:00$/, "")}</span>)}
        {rows.map((row, r) => <div key={r} className="heat-row" style={{ display: "contents" }}>
          <span className="heat-label">{row.label}</span>
          {row.values.map((cell, c) => cell === null
            ? <span key={c} className="heat-cell is-none" aria-hidden="true" />
            : <button key={c} type="button" tabIndex={focusAt===r+"-"+c?0:-1} className="heat-cell" data-active={active?.[0] === r && active?.[1] === c ? "" : undefined}
              style={{ "--cell": cell ? `var(--seq-${Math.ceil(cell / max * 6)})` : "var(--surface-2)",
                "--cell-ink": cell / max > 2 / 3 ? "var(--bg)" : "var(--ink)" } as React.CSSProperties} aria-label={`${row.full}, ${cols[c]}: ${fmt(cell, unit)}`}
              onPointerEnter={() => setActive([r, c])} onFocus={event => {
                setActive([r,c]);setCursor(r+"-"+c);
                const button=event.currentTarget;
                const scroller=button.closest(".heat-scroll");
                const label=button.parentElement?.querySelector(".heat-label");
                if(scroller && label){
                  const left=label.getBoundingClientRect().right+3;
                  const edge=button.getBoundingClientRect().left;
                  if(edge<left)scroller.scrollLeft-=left-edge;
                }
              }} onClick={() => setActive([r, c])}
              onKeyDown={event => {
                if (event.key === "Escape") { setActive(null); return; }
                const move: Record<string, [number, number]> = { ArrowLeft: [0,-1], ArrowRight: [0,1], ArrowDown: [1,0], ArrowUp: [-1,0] };
                if (!Object.hasOwn(move, event.key)) return;
                event.preventDefault();
                const [dy, dx] = move[event.key];
                event.currentTarget.closest(".heat-grid")?.querySelector<HTMLButtonElement>(`button[data-pos="${r+dy}-${c+dx}"]`)?.focus();
              }} data-pos={`${r}-${c}`}>{cell || "·"}</button>)}
        </div>)}
      </div>
    </div>
    <figcaption className="heat-readout" aria-live="polite">
      {active && value !== null ? <><b>{rows[active[0]].full}, {cols[active[1]]}</b> · {fmt(value, unit)}</> : <span>Точка — 0. Пунктир — вне периода.</span>}
      <span className="heat-scale" aria-hidden="true">меньше <i /> больше</span>
    </figcaption>
  </figure>;
}

type PeriodPoint = Pick<MonthRow,"month"|"label"|"full"|"clients"|"revenue"|"partial">;

export function MonthlyCharts({rows}:{rows:PeriodPoint[]}){
  const [index,pick]=useState(()=>Math.max(0,rows.length-1));
  const row=rows[index];
  if(!row)return <p className="chart-empty">За период нет данных.</p>;
  const series=(key:"clients"|"revenue")=>rows.map(r=>({
    label:r.label,full:r.full,values:[r[key]],partial:r.partial,
  }));
  return <div className="month-inspector">
    <div className="month-reader" role="group" aria-label="Месяц на графиках">
      <button className="icon-btn" type="button" aria-label="Предыдущий месяц на графиках"
        disabled={index===0} onClick={()=>pick(index-1)}><Icon name="chevron-left"/></button>
      <span aria-live="polite" aria-atomic="true"><b>{row.full}</b>
        <small>{row.partial ? "Неполный месяц" : "Полный месяц"}</small>
        <span className="visually-hidden">Клиенты {row.clients}, выручка {fmt(row.revenue,"sum")}</span>
      </span>
      <button className="icon-btn" type="button" aria-label="Следующий месяц на графиках"
        disabled={index===rows.length-1} onClick={()=>pick(index+1)}><Icon name="chevron-right"/></button>
    </div>
    <div className="an-pair">
      <Columns caption="Клиенты" unit="count" explainPartial={false} height={170}
        selected={index} pick={pick} columns={series("clients")} keys={[{label:"Клиентов",color:"var(--s1)"}]}/>
      <Columns caption="Выручка" unit="sum" explainPartial={false} height={170}
        selected={index} pick={pick} columns={series("revenue")} keys={[{label:"Выручка",color:"var(--income)"}]}/>
    </div>
  </div>;
}
