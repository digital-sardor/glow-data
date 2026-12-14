"use client";

import { ColumnStack } from "./column-stack";
import { shareLabels, paymentColumns } from "../../lib/report-series";
import { fullNumber, inUnit } from "../../lib/money-format";

import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";

/* Графики Glow Data. Линии — монотонное сглаживание Фритча — Карлсона (D-023):
   кривая не выходит за значения соседних точек и не уходит под ноль, где данных ниже нуля нет. */

type Pt = [number, number];

export function monotonePath(points: Pt[]): string {
  const n = points.length;
  if (!n) return "";
  if (n === 1) return `M${points[0][0]},${points[0][1]}`;
  const dx: number[] = [], slope: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    dx[i] = points[i + 1][0] - points[i][0];
    slope[i] = (points[i + 1][1] - points[i][1]) / (dx[i] || 1);
  }
  const tangent: number[] = [slope[0]];
  for (let i = 1; i < n - 1; i++) tangent[i] = slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2;
  tangent[n - 1] = slope[n - 2];
  for (let i = 0; i < n - 1; i++) {
    if (slope[i] === 0) { tangent[i] = 0; tangent[i + 1] = 0; continue; }
    const a = tangent[i] / slope[i], b = tangent[i + 1] / slope[i];
    const h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); tangent[i] = t * a * slope[i]; tangent[i + 1] = t * b * slope[i]; }
  }
  let d = `M${points[0][0].toFixed(1)},${points[0][1].toFixed(1)}`;
  for (let i = 0; i < n - 1; i++) {
    const [x0, y0] = points[i], [x1, y1] = points[i + 1], h = dx[i] / 3;
    d += `C${(x0 + h).toFixed(1)},${(y0 + tangent[i] * h).toFixed(1)} ${(x1 - h).toFixed(1)},${(y1 - tangent[i + 1] * h).toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`;
  }
  return d;
}

function useWidth(fallback: number, min = 240) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fallback);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(min, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

function niceMax(value: number) {
  if (value <= 0) return 1;
  const power = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find(item => item * power >= value / 4)! * power;
  return Math.ceil(value / step) * step;
}

/** Подпись значения на графике в «млн» (без единицы) — правило D-037: «33,7», «36,450». */
export const mln = (value: number) => value === 0 ? "0" : inUnit(value, "млн");
// Деления оси — до двух знаков, чтобы шаг читался ровным (0,75 · 1,5 · 2,25).
const tickText = (value: number) => value === 0 ? "0" : (value / 1_000_000).toLocaleString("ru-RU", { maximumFractionDigits: 2 });
export const sum = (value: number) => `${value < 0 ? "−" : ""}${Math.abs(value).toLocaleString("ru-RU")}\u00a0сум`;

/** Наведение и касание: открыта одна подсказка на странице, касание мимо графика её закрывает. */
/** Столбики и точки графика с клавиатуры: фокус на графике, ←/→ по точкам, Home/End — края, Esc — убрать подсказку. */
function chartKeys(count: number, hover: number | null, set: (value: number | null) => void) {
  return {
    tabIndex: 0,
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => {
      const moves: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1 };
      if (event.key in moves) { event.preventDefault(); set(Math.min(count - 1, Math.max(0, (hover ?? (moves[event.key] > 0 ? -1 : count)) + moves[event.key]))); }
      else if (event.key === "Home") { event.preventDefault(); set(0); }
      else if (event.key === "End") { event.preventDefault(); set(count - 1); }
      else if (event.key === "Escape") set(null);
    },
    onBlur: () => set(null),
  };
}

function useHover(stage: RefObject<HTMLDivElement | null>) {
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

type TipRow = { color?: string; dashed?: boolean; label: string; value: string };
function Tip({ x, y, width, title, rows }: { x: number; y: number; width: number; title: string; rows: TipRow[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [own, setOwn] = useState(190);
  useLayoutEffect(() => { if (ref.current) setOwn(ref.current.offsetWidth); }, [title, rows.length]);
  const left = Math.max(0, Math.min(x - own / 2, width - own));
  return <div ref={ref} className="tip" style={{ left, top: Math.max(y - 12, 0), transform: "translateY(-100%)" }} role="status">
    <b>{title}</b>
    {rows.map((row, index) => <div className="tip-row" key={index}>
      <span>{row.color && <i style={{ background: row.color }} />}{row.label}</span><span>{row.value}</span>
    </div>)}
  </div>;
}

/** Легенда-кнопки (глава книги «Графики»): нажатие прячет ряд, двойное — оставляет только его. Последний видимый ряд не прячется. */
export function ToggleLegend({ items, hidden, onChange }: { items: { key: string; label: string; color: string }[]; hidden: string[]; onChange: (next: string[]) => void }) {
  const toggle = (key: string) => {
    const next = hidden.includes(key) ? hidden.filter(item => item !== key) : [...hidden, key];
    if (next.length < items.length) onChange(next);
  };
  return <div className="chart-legend chart-legend-btns" role="group" aria-label="Ряды графика">{items.map(item =>
    <button key={item.key} type="button" aria-pressed={!hidden.includes(item.key)} onClick={() => toggle(item.key)}
      onDoubleClick={() => onChange(items.filter(other => other.key !== item.key).map(other => other.key))}
      title="Нажатие прячет ряд, двойное — оставляет только его">
      <i style={{ background: item.color }} />{item.label}
    </button>)}</div>;
}

export function Legend({ items }: { items: { label: string; color: string; kind?: "bar" | "line" | "dashed" }[] }) {
  return <div className="chart-legend">{items.map((item, index) => <span key={index}>
    <i className={item.kind === "line" ? "line" : item.kind === "dashed" ? "dashed" : undefined} style={{ background: item.kind === "dashed" ? undefined : item.color }} />
    {item.label}
  </span>)}</div>;
}

/** Плавная линия с областью и прошлым периодом пунктиром. */
export function LineChart({ labels, series, height = 240, unit: unitForms = "млн сум", caption, partialLast = false, whole = false }: {
  labels: string[];
  series: { label: string; color: string; values: (number | null)[]; dashed?: boolean; area?: boolean;
    /** Подпись точки в подсказке (своя дата у каждого ряда при сравнении). */ points?: string[] }[];
  height?: number; /** Для рядов в штуках можно дать три формы: ["приём", "приёма", "приёмов"]. */ unit?: string | [string, string, string]; caption: string;
  /** Последняя точка — неполная неделя или месяц (находка T1-14): отрезок к ней пунктиром, подпись «идёт». */
  partialLast?: boolean;
  /** Ряды — штуки, а не деньги (кабинеты, приёмы): деления и подписи целыми числами, без «млн». Панель сервиса. */ whole?: boolean;
}) {
  const [ref, width] = useWidth(640);
  const [hover, setHover] = useHover(ref);
  const gradient = useId();
  const unitFor = (value: number) => typeof unitForms === "string" ? unitForms : pluralForm(value, unitForms);
  const unit = unitFor(5);
  const pad = { l: 34, r: 12, t: 14, b: 26 };
  const all = series.flatMap(item => item.values.filter((value): value is number => value !== null));
  const max = whole ? Math.max(4, Math.ceil(Math.max(0, ...all) * 1.05 / 4) * 4) : niceMax(Math.max(0, ...all));
  const count = labels.length;
  const x = (index: number) => pad.l + (count <= 1 ? 0 : (index / (count - 1)) * (width - pad.l - pad.r));
  const min = Math.min(0, ...all) < 0 ? -niceMax(-Math.min(...all)) : 0;
  const y = (value: number) => pad.t + (1 - (value - min) / (max - min)) * (height - pad.t - pad.b);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(part => min + part * (max - min));
  if (min < 0 && !ticks.includes(0)) {
    const closest = ticks.reduce((a, b) => Math.abs(a) < Math.abs(b) ? a : b);
    ticks[ticks.indexOf(closest)] = 0;
  }
  pad.l = Math.max(pad.l, ...ticks.map(tick => (whole ? fullNumber(tick) : tickText(tick)).length * 7 + 11));
  const every = Math.max(1, Math.ceil(count / Math.max(2, Math.floor(width / 64))));

  function move(event: PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const index = Math.round(((event.clientX - box.left - pad.l) / (width - pad.l - pad.r)) * (count - 1));
    setHover(Math.min(count - 1, Math.max(0, index)));
  }
  const main = series[0];
  const lastIndex = main.values.reduce<number>((last, value, index) => value === null ? last : index, -1);

  return <div className="chart">
    {/* Один ряд — имя уже в заголовке, легенда не нужна (dataviz, V-026). */}
    {series.length > 1 && <Legend items={series.map(item => ({ label: item.label, color: item.color, kind: item.dashed ? "dashed" : "line" }))} />}
    <div className="chart-stage chart-lines" ref={ref} data-hover={hover !== null ? "" : undefined} {...chartKeys(count, hover, setHover)}>
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={caption}
        onPointerMove={move} onPointerDown={move} onPointerLeave={event => event.pointerType === "mouse" && setHover(null)}>
        <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor={main.color} stopOpacity="0.29" /><stop offset="1" stopColor={main.color} stopOpacity="0.015" />
        </linearGradient></defs>
        <g className="chart-grid">{ticks.map(tick => <line data-zero={tick === 0 ? "" : undefined} key={tick} x1={pad.l} x2={width - pad.r} y1={y(tick)} y2={y(tick)} />)}</g>
        <g className="chart-axis">
          {ticks.map(tick => <text key={tick} x={pad.l - 8} y={y(tick) + 4} textAnchor="end">{whole ? Math.round(tick).toLocaleString("ru-RU") : tickText(tick)}</text>)}
          {labels.map((label, index) => (index % every === 0 && count - 1 - index >= every) || index === count - 1 ?
            <text key={index} x={x(index)} y={height - 6} textAnchor={index === 0 ? "start" : index === count - 1 ? "end" : "middle"}>{label}</text> : null)}
        </g>
        {series.slice().reverse().map((item, index) => {
          const points = item.values.map((value, index) => value === null ? null : [x(index), y(value)] as Pt).filter((point): point is Pt => point !== null);
          const cut = partialLast && item === main && points.length >= 2;
          const path = monotonePath(cut ? points.slice(0, -1) : points);
          return <g key={index}>
            {/* Заливка — только под полными периодами: неполный хвост не рисует «обвал» (A-090, B-039). */}
            {item.area && points.length > 1 && <path className="chart-area draw-fade" fill={`url(#${gradient})`}
              d={`${path}L${(cut ? points.at(-2)! : points.at(-1)!)[0]},${y(0)}L${points[0][0]},${y(0)}Z`} />}
            <path className={item.dashed ? "chart-line-prev" : "chart-line draw-line"} pathLength={item.dashed ? undefined : 1}
              stroke={item.dashed ? undefined : item.color} d={path} />
            {cut && <path className="chart-line-partial" stroke={item.dashed ? "var(--ink-3)" : item.color}
              d={monotonePath(points.slice(-2))} />}
          </g>;
        })}
        {lastIndex >= 0 && hover === null && <g>
          <circle className="chart-dot" cx={x(lastIndex)} cy={y(main.values[lastIndex] ?? 0)} r={4.5} fill={main.color} />
          {/* Подпись последней точки, как в книге: итог виден без наведения. */}
          <text className="chart-last" x={x(lastIndex) - (lastIndex > count / 2 ? 8 : -8)} y={Math.max(pad.t + 10, y(main.values[lastIndex] ?? 0) - 10)}
            textAnchor={lastIndex > count / 2 ? "end" : "start"}>{whole ? (main.values[lastIndex] ?? 0).toLocaleString("ru-RU") : mln(main.values[lastIndex] ?? 0)} {whole ? unitFor(main.values[lastIndex] ?? 0) : unit}{partialLast ? " · неполн." : ""}</text>
        </g>}
        {hover !== null && <g>
          <line className="chart-cursor" x1={x(hover)} x2={x(hover)} y1={pad.t} y2={height - pad.b} />
          {series.map((item, index) => item.values[hover] !== null && item.values[hover] !== undefined &&
            <circle key={index} className="chart-dot" cx={x(hover)} cy={y(item.values[hover]!)} r={4} fill={item.dashed ? "var(--ink-3)" : item.color} />)}
        </g>}
      </svg>
      {hover !== null && <Tip x={x(hover)} y={y(Math.max(...series.map(item => item.values[hover] ?? 0)))} width={width}
        title={labels[hover]} rows={series.map(item => ({ label: item.points?.[hover] ?? item.label, color: item.dashed ? "var(--ink-3)" : item.color,
          value: item.values[hover] === null || item.values[hover] === undefined ? "—" : whole ? `${item.values[hover]!.toLocaleString("ru-RU")} ${unitFor(item.values[hover]!)}` : sum(item.values[hover]!) }))} />}
    </div>
    <p className="visually-hidden">{caption}. Единица шкалы: {unit}.</p>
  </div>;
}

/** Столбцы с накоплением по видам поступлений; возвраты вниз штриховкой. */
export function StackedBars({ columns, keys, height = 240, caption }: {
  /** partial — месяц ещё идёт: столбец светлее и подписан «идёт». */
  columns: { label: string; full: string; parts: Record<string, number>; negative?: number; partial?: boolean }[];
  keys: { key: string; label: string; color: string }[];
  height?: number; caption: string;
}) {
  const [ref, width] = useWidth(640);
  const [hover, setHover] = useHover(ref);
  const pattern = useId();
  const [hidden, setHidden] = useState<string[]>([]);
  const allKeys = keys;
  keys = keys.filter(key => !hidden.includes(key.key));
  const pad = { l: 34, r: 11, t: 22, b: 26 };
  const visibleKeys = keys.map(key => key.key);
  const stacks = columns.map(column => paymentColumns(column.parts, column.negative ?? 0, visibleKeys));
  const corrected = columns.some(column => (column.negative ?? 0) < 0 || keys.some(key => (column.parts[key.key] ?? 0) < 0));
  const totals = stacks.map(stack => stack.up);
  const negMax = Math.max(0, ...stacks.map(stack => stack.down));
  const max = niceMax(Math.max(1, ...totals));
  const plot = max / (max + negMax) * (height - pad.t - pad.b);
  const zero = pad.t + plot;
  const y = (value: number) => (value / max) * plot;
  const slot = (width - pad.l - pad.r) / Math.max(1, columns.length);
  const bar = Math.min(34, slot * 0.62);
  const ticks = [0, 0.5, 1].map(part => part * max);
  const every = Math.max(1, Math.ceil(columns.length / Math.max(3, Math.floor(width / 46))));
  // Лучший из полных месяцев подписан суммой; неполный текущий месяц в сравнении не участвует.
  const best = columns.length > 2 ? totals.reduce((top, value, index) => !columns[index].partial && value > 0 && (top < 0 || value > totals[top]) ? index : top, -1) : -1;

  return <div className="chart">
    <div className="chart-legend-row">
      <ToggleLegend items={allKeys} hidden={hidden} onChange={setHidden} />
      {(negMax > 0 || corrected) && <span className="refund-key"><i />{corrected ? "Возвраты и исправления" : "Возвраты"}</span>}
    </div>
    <div className="chart-stage" ref={ref} data-hover={hover !== null ? "" : undefined} {...chartKeys(columns.length, hover, setHover)}>
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={caption}
        onPointerLeave={event => event.pointerType === "mouse" && setHover(null)}>
        <defs><pattern id={pattern} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="6" height="6" fill="var(--surface-3)" /><rect width="3" height="6" fill="var(--s-other)" />
        </pattern>
          {keys.map(key => <linearGradient key={key.key} id={`${pattern}-${key.key}`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={key.color} />
            <stop offset="1" stopColor={key.color} stopOpacity=".73" />
          </linearGradient>)}
        </defs>
        <g className="chart-grid">{ticks.map(tick => <line data-zero={tick === 0 ? "" : undefined} key={tick} x1={pad.l} x2={width - pad.r} y1={zero - y(tick)} y2={zero - y(tick)} />)}</g>
        <g className="chart-axis">
          {ticks.map(tick => <text key={tick} x={pad.l - 8} y={zero - y(tick) + 4} textAnchor="end">{mln(tick)}</text>)}
          {columns.map((column, index) => (index % every === 0 && columns.length - 1 - index >= every) || index === columns.length - 1 ?
            <text key={index} x={pad.l + slot * index + slot / 2} y={height - 6} textAnchor="middle">{column.label}{column.partial && slot < 58 ? "*" : ""}</text> : null)}
        </g>
        {columns.map((column, index) => {
          const slices = keys.map(key => ({ height: y(column.parts[key.key] ?? 0), fill: `url(#${pattern}-${key.key})` }));
          if ((column.negative ?? 0) < 0) slices.push({ height: y(-column.negative!), fill: `url(#${pattern})` });
          const recent = index === columns.length - 1;
          const cx = pad.l + slot * index + (slot - bar) / 2;
          return <g key={index} className={column.partial ? "chart-bar is-partial" : "chart-bar"} data-active={hover === index ? "" : undefined} data-recent={recent ? "" : undefined}
            onPointerEnter={() => setHover(index)} onPointerDown={() => setHover(index)}>
            {/* Полоса-мишень для наведения; не красится: голубой фон читался как данные (B-030). */}
            <rect x={pad.l + slot * index} y={pad.t} width={slot} height={height - pad.t - pad.b} fill="transparent" rx={4} />
            <ColumnStack x={cx} baseline={zero} width={bar} slices={slices} index={index} />
            {totals[index] > 0 && hover === null && (slot >= 58 || index === best || recent) &&
              <text className="chart-last" x={recent ? Math.min(width - 2, pad.l + slot * (index + 1)) : cx + bar / 2} y={zero - y(totals[index]) - 6} textAnchor={recent ? "end" : "middle"}>
                {mln(totals[index])}{column.partial && slot >= 58 ? " · неполн." : ""}
              </text>}
            {stacks[index].down > 0 && <ColumnStack x={cx} baseline={zero} width={bar} down index={index}
              slices={[{ height: y(stacks[index].down), fill: `url(#${pattern})` }]} />}
          </g>;
        })}
        <line className="chart-zero" x1={pad.l} x2={width - pad.r} y1={zero} y2={zero} />
      </svg>
      {hover !== null && <Tip x={pad.l + slot * hover + slot / 2} y={zero - y(totals[hover])} width={width} title={columns[hover].full}
        rows={[...keys.map(key => ({ label: key.label, color: key.color, value: sum(columns[hover].parts[key.key] ?? 0) })),
          ...((columns[hover].negative ?? 0) !== 0 ? [{ label: (columns[hover].negative ?? 0) > 0 ? "Возвраты" : "Отмена возвратов", color: "var(--s-other)", value: sum(-(columns[hover].negative ?? 0)) }] : []),
          { label: hidden.length ? "Выбрано с учётом возвратов" : "Касса", value: sum(stacks[hover].net) }]} />}
    </div>
    {slot < 58 && columns.some(column => column.partial) && <p className="chart-month-note">* Неполный месяц</p>}
  </div>;
}

/** Мини-график для плитки: без осей, точка на последнем значении. */
export function Sparkline({ values, color = "var(--s1)", label, partial = false }: { values: number[]; color?: string; label: string; partial?: boolean }) {
  // Рисуем в настоящих пикселях: без растяжения линия не рвётся, а точка остаётся кругом.
  const [ref, width] = useWidth(160, 60);
  const height = 34;
  const gradient = useId();
  if (values.length < 2 || values.every(value => value === 0)) return null;
  const max = Math.max(...values), min = Math.min(0, ...values);
  const x = (index: number) => 3 + (index / (values.length - 1)) * (width - 8);
  const y = (value: number) => 4 + (1 - (value - min) / (max - min || 1)) * (height - 8);
  const points = values.map((value, index) => [x(index), y(value)] as Pt);
  // Неполный последний период (текущий месяц) не рисуем: хвост вниз читался как обвал (B-027, V-009).
  // Линия кончается последним полным периодом; сам текущий период — в числе плитки.
  const cut = partial && points.length > 2;
  const shown = cut ? values.slice(0, -1) : values;
  const sx = (index: number) => 3 + (index / (shown.length - 1)) * (width - 8);
  const sMax = Math.max(...shown), sMin = Math.min(0, ...shown);
  const sy = (value: number) => 4 + (1 - (value - sMin) / (sMax - sMin || 1)) * (height - 8);
  const drawn = cut ? shown.map((value, index) => [sx(index), sy(value)] as Pt) : points;
  const path = monotonePath(drawn);
  return <div ref={ref} className="spark-box">
    <svg className="spark" viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label={label}>
      <defs><linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor={color} stopOpacity="0.18" /><stop offset="1" stopColor={color} stopOpacity="0" />
      </linearGradient></defs>
      <path className="draw-fade" d={`${path}L${drawn.at(-1)![0]},${height}L${drawn[0][0]},${height}Z`} fill={`url(#${gradient})`} />
      <path className="draw-line" pathLength={1} d={path} fill="none" stroke={color} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={drawn.at(-1)![0]} cy={drawn.at(-1)![1]} r={2.6} fill={color} />
    </svg>
  </div>;
}

/** Кольцо долей с легендой-списком. */
export function Donut({ parts, center, caption }: { parts: { label: string; value: number; color: string }[]; center: ReactNode; caption: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const total = parts.reduce((all, part) => all + part.value, 0) || 1;
  const labels = shareLabels(parts.map(part => part.value));
  const radius = 52, stroke = 16, circumference = 2 * Math.PI * radius;
  let offset = 0;
  return <div className="donut-wrap">
    <svg viewBox="0 0 132 132" width={132} height={132} role="img" aria-label={caption} onPointerLeave={() => setHover(null)}>
      <g transform="rotate(-90 66 66)">
        <circle cx={66} cy={66} r={radius} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />
        {parts.map((part, index) => {
          const length = (part.value / total) * circumference;
          const dash = `${Math.max(length - 2, 0.5)} ${circumference}`;
          const element = <circle key={part.label} className="draw-arc" style={{ animationDelay: `${Math.min(index, 5) * 28}ms`, transition: "opacity 160ms" }}
            cx={66} cy={66} r={radius} fill="none" stroke={part.color} strokeWidth={hover === index ? stroke + 4 : stroke}
            strokeDasharray={dash} strokeDashoffset={-offset} opacity={hover === null || hover === index ? 1 : 0.35}
            onPointerEnter={() => setHover(index)} />;
          offset += length;
          return element;
        })}
      </g>
      <text x={66} y={62} textAnchor="middle" className="donut-center">{hover === null ? "всего" : parts[hover].label.length > 11 ? parts[hover].label.slice(0, 10) + "…" : parts[hover].label}</text>
      <text x={66} y={80} textAnchor="middle" className="donut-total">{hover === null ? center : `${labels[hover]} %`}</text>
    </svg>
    <ul className="share-list">{parts.map((part, index) => <li key={part.label} data-active={hover === index ? "" : undefined} onPointerEnter={() => setHover(index)} onPointerLeave={() => setHover(null)}>
      <i style={{ background: part.color }} /><span>{part.label}</span><span className="num">{fullNumber(part.value)} сум</span>
      <span className="pct">{labels[index]} %</span>
    </li>)}</ul>
  </div>;
}

/** Горизонтальные полосы «этот период и сравнение» (глава «Графики», сгруппированные горизонтальные столбцы).
    Толстая полоса — выбранный период, тонкая под ней — сравнение. Подписи и суммы — текстом, цвет не единственный признак. */
export function CompareBars({ rows, nowLabel, cmpLabel, caption }: {
  rows: { label: string; now: number; before: number | null }[]; nowLabel: string; cmpLabel: string | null; caption: string;
}) {
  const values = rows.flatMap(row => [row.now, row.before ?? 0]);
  const min = Math.min(0, ...values), max = Math.max(0, ...values);
  const scale = (value: number) => 100 * value / (max - min || 1);
  const bar = (value: number) => ({
    left: `${scale(Math.min(0, value) - min)}%`,
    width: `${scale(Math.abs(value))}%`,
    transformOrigin: value < 0 ? "right" : "left",
  });
  const axis = min < 0 && <b style={{ left: `${scale(-min)}%` }} />;
  return <figure className="hbars report-bars" aria-label={caption}>
    {cmpLabel && <Legend items={[{ label: nowLabel, color: "var(--s1)" }, { label: cmpLabel, color: "var(--ink-4)" }]} />}
    <ul>{rows.map((row, index) => {
      const delta = row.before && row.before > 0 && row.now >= 0 ? Math.round((row.now / row.before - 1) * 100) : null;
      return <li key={row.label} style={{ animationDelay: `${Math.min(index, 4) * 24}ms` }}>
        <div className="hbars-head">
          <span>{row.label}</span>
          <b data-negative={row.now < 0 ? "" : undefined} className="num">{sum(row.now)}</b>
          {cmpLabel && <small className="num">Было {sum(row.before ?? 0)}
            {delta !== null && <> · {delta > 0 ? "+" : ""}{fullNumber(delta)} %</>}
          </small>}
        </div>
        <div className="hbars-track"><i className="hbars-now" style={bar(row.now)} />{axis}</div>
        {cmpLabel && <div className="hbars-track hbars-track-prev"><i style={bar(row.before ?? 0)} />{axis}</div>}
      </li>;
    })}</ul>
  </figure>;
}

/** Простые полосы значения (остаток по препаратам): подпись, полоса, точное значение справа. */
export function ValueBars({ rows, caption }: { rows: { label: string; value: number; text: string; tone?: "warn" | "bad"; note?: string }[]; caption: string }) {
  const max = Math.max(1, ...rows.map(row => row.value));
  return <figure className="hbars hbars-plain" aria-label={caption}>
    <ul>{rows.map((row, index) => <li key={row.label} style={{ animationDelay: `${index * 40}ms` }} data-tone={row.tone}>
      <div className="hbars-head"><span>{row.label}{row.note && <small className="hbars-note"> · {row.note}</small>}</span><b className="num">{row.text}</b></div>
      <div className="hbars-track"><i className="hbars-now" style={{ width: `${Math.max((row.value / max) * 100, row.value > 0 ? 2 : 0)}%` }} /></div>
    </li>)}</ul>
  </figure>;
}

function pluralForm(value: number, [one, few, many]: [string, string, string]) {
  const n = Math.abs(value) % 100, d = n % 10;
  if (n > 10 && n < 20) return many;
  if (d === 1) return one;
  return d >= 2 && d <= 4 ? few : many;
}
