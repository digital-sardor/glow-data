"use client";

import { MoreRows } from "../ui/more-rows";

import "../clients/clients.css";
import "./stock.css";
import Link from "next/link";
import { useDeferredValue, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Empty, FitMoney, Icon, Section, Tag, type IconName } from "../ui";
import { Sheet } from "../ui/pickers";
import { DayGroups, operationsText } from "../ui/day-groups";
import { ReverseEntry } from "../../app/cabinet/ledger-controls";
import { nameMatches } from "../../lib/translit";
import { dateShort, dateText } from "../../lib/dates";
import { useCan } from "../../features/tier/client";
import type { StockBatch, StockMove, StockOverview, StockProduct, TraceRow } from "../../lib/stock";
import { fullNumber } from "../../lib/money-format";

import { unitOf } from "../../features/stock2/quantity";

/* «Препараты» как в CRM (D-038): сводка, сегменты со счётчиками, поиск, четыре вида и быстрый просмотр препарата
   с прослеживаемостью серии (кому введена партия). Только чтение и навигация: приход — формой справа,
   отмена движения — обратной записью; движения склада не правятся и не удаляются (правило 4). */

const views = [
  { id: "products", label: "Препараты", icon: "vial" },
  { id: "batches", label: "Партии", icon: "table" },
  { id: "expiry", label: "Сроки", icon: "clock" },
  { id: "moves", label: "Движения", icon: "reverse" },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
type View = (typeof views)[number]["id"];

const segments = [
  { id: "all", label: "Все" },
  { id: "stock", label: "В наличии" },
  { id: "low", label: "Заканчивается" },
  { id: "soon", label: "Срок скоро" },
  { id: "expired", label: "Просрочено" },
  { id: "used", label: "Израсходованные" },
] as const;
type Segment = (typeof segments)[number]["id"];

const segmentHints: Partial<Record<Segment, string>> = {
  low: "Хватит меньше чем на 30 дней — по расходу за последние 90 дней.",
  soon: "Срок годности партии — через 90 дней или раньше. Используйте эти партии первыми.",
  expired: "Срок годности прошёл, а остаток есть. Такие партии не используются при закрытии приёма.",
  used: "Партии, от которых ничего не осталось. История и кому введено — сохраняются.",
};

const PREFS = "glow-stock-view";
const SOON_DAYS = 90, LOW_DAYS = 30;
const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * 86_400_000).toISOString().slice(0, 10);
const plural = (n: number, one: string, few: string, many: string) => {
  const a = Math.abs(n) % 100, d = a % 10;
  return a > 10 && a < 20 ? many : d === 1 ? one : d >= 2 && d <= 4 ? few : many;
};
const daysText = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;
const batchesText = (n: number) => `${n}\u00a0${plural(n, "партия", "партии", "партий")}`;
const productsText = (n: number) => `${n}\u00a0${plural(n, "препарат", "препарата", "препаратов")}`;
const visitsText = (n: number) => `${n} ${plural(n, "приём", "приёма", "приёмов")}`;
const sum = (value: number) => `${fullNumber(value)} сум`; // минус — «−» (было «-70 000 сум» в движениях)
const series = (value: string) => value.replace(/-/g, "‑");
const months = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

type ProductView = StockProduct & {
  batches: StockBatch[]; live: StockBatch[]; daysLeft: number | null;
  nearest: StockBatch | null; expiredLive: number; soonLive: number;
  status: "ok" | "low" | "soon" | "expired" | "out";
};

const statusText: Record<ProductView["status"], { label: string; tone: "good" | "warn" | "bad" | "outline" | "accent" }> = {
  ok: { label: "В наличии", tone: "good" },
  low: { label: "Заканчивается", tone: "warn" },
  soon: { label: "Срок скоро", tone: "warn" },
  expired: { label: "Есть просрочка", tone: "bad" },
  out: { label: "Нет в наличии", tone: "outline" },
};

function until(today: string, batch: StockBatch) { return daysBetween(today, batch.expiry); }

function batchSegment(today: string, product: ProductView | undefined, b: StockBatch, seg: Segment) {
  const left = until(today, b);
  switch (seg) {
    case "all": return true;
    case "stock": return b.quantity > 0;
    case "low": return b.quantity > 0 && product?.status === "low";
    case "soon": return b.quantity > 0 && left >= 0 && left <= SOON_DAYS;
    case "expired": return b.quantity > 0 && left < 0;
    case "used": return b.quantity <= 0;
  }
}
function productSegment(p: ProductView, seg: Segment) {
  switch (seg) {
    case "all": return true;
    case "stock": return p.quantity > 0;
    case "low": return p.status === "low";
    case "soon": return p.soonLive > 0;
    case "expired": return p.expiredLive > 0;
    case "used": return p.quantity <= 0;
  }
}

/** «100 ед.», «5 мл» не отрываются от числа при переносе названия. */
const keepUnit = (name: string) => name.replace(/(\d)\s+(?=[^\s\d])/g, "$1\u00a0");

/** Количество до трёх знаков с запятой: после дробного списания не «0.2999999999999998», а «0,3». */
const qty = (value: number) => value.toLocaleString("ru-RU", { maximumFractionDigits: 3 });
const MONTHS_SHORT = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const monthShort = (month: string) => MONTHS_SHORT[Number(month.slice(5, 7)) - 1] ?? "";

function useStockDetail<T>(source: StockOverview, active: boolean, path: string) {
  const [result, setResult] = useState<{ source: StockOverview; value: T | null } | null>(null);
  const value = result?.source === source ? result.value : undefined;
  useEffect(() => {
    if (!active || value !== undefined) return;
    const controller = new AbortController();
    fetch(path, { cache: "no-store", signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const next: T = await response.json();
        if (!controller.signal.aborted) setResult({ source, value: next });
      })
      .catch(() => { if (!controller.signal.aborted) setResult({ source, value: null }); });
    return () => controller.abort();
  }, [active, source, path, value]);
  return { value, retry: () => setResult(null) };
}

export function StockWorkspace({ data: source, initial, form }: { data: StockOverview; initial: Record<string, string | undefined>; form: ReactNode }) {
  const { today } = source;
  const [chosen, setView] = useState<View>(() => views.find(v => v.id === initial.view)?.id ?? "products");
  // Базовая версия: вид «Движения» — Pro (реестр функций); сохранённый выбор не стирается, показываем «Препараты».
  const canMoves = useCan("stockMovements");
  const view: View = !canMoves && chosen === "moves" ? "products" : chosen;
  const history = useStockDetail<StockMove[]>(source, view === "moves" && source.moves === null, "/api/stock/movements");
  const movements = source.moves ?? history.value;
  const shownViews = canMoves ? views : views.filter(item => item.id !== "moves");
  const [selection, setSeg] = useState<Segment>(() => segments.find(s => s.id === initial.seg)?.id ?? "all");
  // «Сроки» показывает только партии с остатком. Предыдущий фильтр не должен
  // давать пустую выдачу или два равнозначных переключателя.
  const seg = view === "expiry" && (selection === "used" || selection === "stock") ? "all" : selection;
  const [q, setQ] = useState(initial.q ?? "");
  const [open, setOpen] = useState<string | null>(initial.open ?? null);
  const [wide, setWide] = useState(false);
  // Форма прихода — листом по кнопке «Приход» (#receive) или по «Приход этого препарата» (?receive=…).
  const [receiving, setReceiving] = useState(false);
  const closeReceive = () => {
    setReceiving(false);
    const params = new URLSearchParams(window.location.search);
    params.delete("receive");
    params.delete("received");
    const next = params.toString();
    window.history.replaceState(window.history.state, "", next ? `?${next}` : window.location.pathname);
  };
  useEffect(() => { if (initial.received) closeReceive(); }, [initial.received]);
  const query = useDeferredValue(q.trim());
  const [traceRequested, setTraceRequested] = useState(false);
  const hasLongTrace = source.batches.some(batch => batch.traceCount > batch.trace.length);
  const trace = useStockDetail<TraceRow[]>(source, hasLongTrace && (traceRequested || !!query), "/api/stock/trace");
  const data = useMemo(() => {
    if (!trace.value) return source;
    const byBatch = new Map<string, TraceRow[]>();
    for (const row of trace.value) {
      const group = byBatch.get(row.batchId);
      if (group) group.push(row);
      else byBatch.set(row.batchId, [row]);
    }
    return { ...source, batches: source.batches.map(batch => {
      const rows = byBatch.get(batch.id) ?? [];
      return { ...batch, trace: rows, traceCount: rows.length };
    }) };
  }, [source, trace.value]);
  const search = useRef<HTMLInputElement>(null);

  // Вид помнится на устройстве; адрес страницы хранит вид, сегмент, поиск и открытый препарат.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    if (initial.view) return;
    try { const saved = localStorage.getItem(PREFS); const found = views.find(v => v.id === saved); if (found) setView(found.id); } catch { /* закрытый режим */ }
  }, [initial.view]);
  const firstWrite = useRef(true);
  useEffect(() => {
    if (firstWrite.current) { firstWrite.current = false; return; }
    try { localStorage.setItem(PREFS, chosen); } catch { /* закрытый режим */ }
    const params = new URLSearchParams();
    if (view !== "products") params.set("view", view);
    if (seg !== "all") params.set("seg", seg);
    if (q) params.set("q", q);
    if (open) params.set("open", open);
    const next = params.toString();
    if (next !== window.location.search.slice(1)) window.history.replaceState(window.history.state, "", (next ? `?${next}` : window.location.pathname) + window.location.hash);
  }, [view, chosen, seg, q, open]);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1100px)");
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener("change", sync);
    // «Приход» в шапке открывает форму листом.
    const hash = () => { if (window.location.hash === "#receive") setReceiving(true); };
    hash();
    // Лист рисуется только в браузере: открываем его после загрузки, иначе разметка сервера и браузера разойдётся.
    if (new URLSearchParams(window.location.search).has("receive")) setReceiving(true);
    window.addEventListener("hashchange", hash);
    // Кнопка «Приход» в шапке — ссылка на #receive: открываем лист и при повторном нажатии.
    const click = (event: MouseEvent) => {
      const link = (event.target as HTMLElement).closest?.('a[href="#receive"]');
      if (link) { event.preventDefault(); setOpen(null); setReceiving(true); }
    };
    document.addEventListener("click", click);
    function keys(event: KeyboardEvent) {
      const typing = (event.target as HTMLElement).closest("input, textarea, select, [contenteditable]");
      if (event.key === "/" && !typing) { event.preventDefault(); search.current?.focus(); }
      if (event.key === "Escape" && !typing && !document.querySelector(".sheet-layer")) setOpen(null);
    }
    window.addEventListener("keydown", keys);
    return () => { media.removeEventListener("change", sync); window.removeEventListener("hashchange", hash); document.removeEventListener("click", click); window.removeEventListener("keydown", keys); };
  }, []);

  const batchIndex = useMemo(() => {
    const grouped = new Map<string, StockBatch[]>();
    const bySeries = new Map<string, StockBatch>();
    for (const b of data.batches) {
      const list = grouped.get(b.productId);
      if (list) list.push(b); else grouped.set(b.productId, [b]);
      bySeries.set(b.productId + ":" + b.series, b);
    }
    return { grouped, bySeries };
  }, [data.batches]);
  const products = useMemo<ProductView[]>(() => data.products.map(p => {
    const batches = batchIndex.grouped.get(p.id) ?? [];
    const live = batches.filter(b => b.quantity > 0).sort((a, b) => a.expiry.localeCompare(b.expiry));
    // Прогноз — только при истории: не меньше трёх приёмов за 90 дней и первый расход не позже, чем 14 дней назад (T3-11).
    const history = p.uses90 >= 3 && p.firstUsed !== null && p.firstUsed <= addDays(today, -14);
    const span = p.firstUsed && p.firstUsed > addDays(today, -90) ? Math.max(14, daysBetween(p.firstUsed, today)) : 90;
    const daysLeft = history && p.used90 > 0 && p.quantity > 0 ? Math.floor(p.quantity / (p.used90 / span)) : null;
    const expiredLive = live.filter(b => until(today, b) < 0).length;
    const soonLive = live.filter(b => { const left = until(today, b); return left >= 0 && left <= SOON_DAYS; }).length;
    const status: ProductView["status"] = p.quantity <= 0 ? "out" : expiredLive ? "expired" : daysLeft !== null && daysLeft < LOW_DAYS ? "low" : soonLive ? "soon" : "ok";
    return { ...p, batches, live, daysLeft, nearest: live[0] ?? null, expiredLive, soonLive, status };
  }).sort((a, b) => (a.quantity <= 0 ? 1 : 0) - (b.quantity <= 0 ? 1 : 0) || a.name.localeCompare(b.name, "ru")), [data, today, batchIndex]);
  const productOf = useMemo(() => new Map(products.map(p => [p.id, p])), [products]);

  const matches = (text: string) => !query || nameMatches(text, query) || text.toLowerCase().includes(query.toLowerCase());
  const batchMatches = (b: StockBatch) => matches(b.name) || matches(b.series) || b.trace.some(t => matches(t.client));
  const foundProducts = products.filter(p => matches(p.name) || p.batches.some(batchMatches));
  const foundBatches = data.batches.filter(b => (view !== "expiry" || b.quantity > 0) && batchMatches(b));
  const foundMoves = view === "moves" ? (movements ?? []).filter(m =>
    matches(m.name) || matches(m.series) || (m.client && matches(m.client))) : [];
  const moveMatches = (m: StockMove, id: Segment) => {
    if (id === "all") return true;
    const batch = batchIndex.bySeries.get(m.productId + ":" + m.series);
    return !!batch && batchSegment(today, productOf.get(m.productId), batch, id);
  };
  const visibleSegments = view === "expiry" ? segments.filter(s => s.id !== "stock" && s.id !== "used") : segments;
  const counts = Object.fromEntries(visibleSegments.map(s => [s.id, view === "products"
    ? foundProducts.filter(p => productSegment(p, s.id)).length
    : view === "moves" ? foundMoves.filter(m => moveMatches(m, s.id)).length
    : foundBatches.filter(b => batchSegment(today, productOf.get(b.productId), b, s.id)).length])) as Record<Segment, number>;
  const shownProducts = foundProducts.filter(p => productSegment(p, seg));
  const shownBatches = foundBatches.filter(b => batchSegment(today, productOf.get(b.productId), b, seg));
  const shownMoves = foundMoves.filter(m => moveMatches(m, seg));
  const loadingCounts = (view === "moves" && !movements) || !!(query && hasLongTrace && !trace.value && view !== "moves");

  // Просроченные партии показываем отдельно, не включая в стоимость доступного запаса.
  const expiredValue = data.batches.filter(b => b.quantity > 0 && until(today, b) < 0).reduce((all, b) => all + b.value, 0);
  const total = products.reduce((all, p) => all + p.value, 0) - expiredValue;
  const liveBatches = data.batches.filter(b => b.quantity > 0);
  const low = products.filter(p => p.status === "low").length;
  const soon = liveBatches.filter(b => { const left = until(today, b); return left >= 0 && left <= SOON_DAYS; });
  const expired = liveBatches.filter(b => until(today, b) < 0);
  const tiles: { id: string; label: string; value: string; money?: number; note: string; seg?: Segment; tone?: "warn" | "bad" }[] = [
    { id: "value", label: "Остаток на складе", value: "", money: total, note: `${productsText(products.filter(p => p.quantity > 0).length)} · ${batchesText(liveBatches.length)}${expiredValue ? ` · без просрочки на ${sum(expiredValue)}` : ""}` },
    { id: "low", label: "Заканчивается", value: String(low), note: low ? "хватит меньше чем на 30 дней" : "по расходу за 90 дней", seg: low ? "low" : undefined, tone: low ? "warn" : undefined },
    expired.length
      ? { id: "soon", label: "Просрочено", value: String(expired.length),
          note: soon.length ? `Ещё ${batchesText(soon.length)} · до 90 дней` : `на ${sum(expiredValue)}`, seg:"expired", tone:"bad" }
      : { id:"soon", label:"Истекает срок", value:String(soon.length),
          note: soon.length ? `за 90 дней · ${sum(soon.reduce((a,b)=>a+b.value,0))}` : "нет партий до 90 дней",
          seg:soon.length ? "soon" : undefined, tone:soon.length ? "warn" : undefined },
    { id: "spent", label: "Расход за 30 дней", value: "", money: data.spent30, note: data.spentBefore30 ? `до этого ${sum(data.spentBefore30)}` : "по себестоимости" },
  ];

  const openProduct = open ? productOf.get(open) ?? null : null;
  const side = wide && view !== "moves";
  const resultCount = view === "products" ? shownProducts.length : view === "moves" ? shownMoves.length : shownBatches.length;
  const reset = () => { setOpen(null); setQ(""); setSeg("all"); };
  const peek = openProduct && <ProductPeek p={openProduct} today={today} onClose={() => setOpen(null)} bare={!wide} requestTrace={() => setTraceRequested(true)} traceFailed={trace.value === null} retryTrace={trace.retry} />;

  if (!data.batches.length) return <div className="cl-root st-root">
    <section className="card"><Empty icon="vial" title="Партий пока нет.">
      Здесь будут препараты по партиям: сколько осталось, на сколько хватит, когда срок годности и кому введена каждая серия. Начните с прихода: что купили, сколько, по какой цене.
    </Empty></section>
    <Section title="Поступление препарата" icon="plus" id="receive" description="Новая партия или докупка той же серии">{form}</Section>
  </div>;

  const receiveSheet = <Sheet open={receiving} onClose={closeReceive} title="Поступление препарата">
    {form}
  </Sheet>;

  return <div className="cl-root st-root">
    <div className="cl-pulse st-pulse" role="list" aria-label="Сводка по складу">
      {tiles.map(tile => {
        const body = <>
          <span className="cl-pulse-label">{tile.label}{tile.seg && <Icon name={seg===tile.seg ? "check" : "arrow-down"} />}</span>
          <b className="cl-pulse-value" data-tone={tile.tone}>{tile.money !== undefined ? <FitMoney value={tile.money} /> : tile.value}</b>
          <span className="cl-pulse-note">{tile.note}</span>
        </>;
        return <div role="listitem" key={tile.id} className="cl-pulse-cell" data-testid={`stock-tile-${tile.id}`}>
          {tile.seg ? <button type="button" className="cl-pulse-tile is-action" aria-pressed={seg === tile.seg}
            onClick={() => {
              const clear=seg===tile.seg && !q.trim();
              setOpen(null); setQ("");
              if (!clear) setView(tile.seg==="low" ? "products" : "expiry");
              setSeg(clear ? "all" : tile.seg!);
            }}>{body}</button>
            : <div className="cl-pulse-tile">{body}</div>}
        </div>;
      })}
    </div>

    <div className="cl-toolbar st-toolbar">
      <div className="search cl-search">
        <Icon name="search" />
        <input ref={search} type="search" value={q} onChange={event => { setOpen(null); setQ(event.target.value); }}
          placeholder="Препарат, серия или клиент" aria-label="Поиск по препаратам" autoComplete="off" enterKeyHint="search" />
        <kbd className="cl-kbd" aria-hidden="true">/</kbd>
      </div>
      <form method="get" action="/cabinet/stock" className="cl-views" role="group" aria-label="Вид склада">
        {shownViews.map(item => <button key={item.id} type="submit" name="view" value={item.id} className="cl-view" aria-pressed={view === item.id}
          onClick={event => {
            event.preventDefault();
            if (item.id === "expiry" && (selection === "stock" || selection === "used")) setSeg("all");
            if (item.id !== view) setOpen(null);
            setView(item.id);
          }} title={item.label}><Icon name={item.icon} /><span>{item.label}</span></button>)}
        {seg !== "all" && <input type="hidden" name="seg" value={seg} />}
        {q && <input type="hidden" name="q" value={q} />}
        {open && <input type="hidden" name="open" value={open} />}
      </form>
    </div>

    <div className="cl-segments" role="group" aria-label="Сегменты склада">
      {visibleSegments.map(s => (s.id === "all" || counts[s.id] > 0 || seg === s.id) && <button key={s.id} type="button" className="chip"
        aria-pressed={seg === s.id} data-seg={s.id} onClick={() => { setOpen(null); setSeg(s.id); }}>
        {s.id === "all" && view === "expiry" ? "С остатком" : s.id === "all" && view === "moves" ? "Операции" : s.label} <span className="count">{loadingCounts ? "…" : counts[s.id]}</span>
      </button>)}
    </div>

    {(segmentHints[seg] || query) && <div className="cl-context">
      {segmentHints[seg] && <p className="cl-hint"><Icon name="info" />{segmentHints[seg]}</p>}
      {query && <div className="cl-active">
        <span>{loadingCounts ? "…" : view === "products" ? productsText(shownProducts.length) : view === "moves" ? operationsText(shownMoves.length) : batchesText(shownBatches.length)}</span>
        <button type="button" className="cl-pill" aria-label="Очистить поиск" onClick={() => { setOpen(null); setQ(""); }}><span>«{query}»</span><Icon name="close" /></button>
        {(resultCount > 0 || loadingCounts) && seg !== "all" && <button type="button" className="cl-reset" onClick={reset}>Сбросить всё</button>}
      </div>}
    </div>}

    <div className="cl-body" data-peek={side && openProduct ? "" : undefined}>
      <section className="cl-main" aria-label="Склад" data-view={view}>
        {view === "moves" && !movements
          ? history.value === null ? <p role="alert">Не удалось загрузить движения. <button className="btn btn-sm" onClick={history.retry}>Повторить</button></p>
            : <p role="status">Загружаем движения…</p>
          : view !== "moves" && query && hasLongTrace && !trace.value ? trace.value === null
            ? <p role="alert">Не удалось загрузить историю партий. <button className="btn btn-sm" onClick={trace.retry}>Повторить</button></p>
            : <p role="status">Ищем по истории партий…</p>
          : resultCount === 0
          ? <Empty icon="search" title="Ничего не нашли." action={<button type="button" className="btn btn-sm" onClick={reset}>Сбросить отбор</button>}>
              Проверьте написание или выберите другой сегмент.</Empty>
          : view === "products" ? <ProductCards products={shownProducts} today={today} open={open} onOpen={setOpen} />
          : view === "batches" ? <BatchTable batches={shownBatches} today={today} open={open} onOpen={setOpen} />
          : view === "expiry" ? <ExpiryView batches={shownBatches} today={today} onOpen={setOpen} />
          : <MovesView moves={shownMoves} />}
      </section>
      {side && peek && <aside className="cl-aside" aria-label={`Препарат: ${openProduct.name}`}>{peek}</aside>}
    </div>
    {receiveSheet}
    {!wide && <Sheet open={Boolean(openProduct)} onClose={() => setOpen(null)} title={openProduct?.name ?? "Препарат"}>{peek}</Sheet>}
  </div>;
}

function stockIcon(name: string, unit: string) {
  const form = (name + " " + unit).toLowerCase();
  if (form.includes("ампул")) return "ampoule";
  if (form.includes("туб") || form.includes("крем")) return "tube";
  if (form.includes("флакон") || form.includes("пилинг") || form.includes("ботул")) return "vial";
  return "syringe";
}

/* ---------- вид «Препараты»: карточка на препарат ---------- */
function ProductCards({ products, today, open, onOpen }: { products: ProductView[]; today: string; open: string | null; onOpen: (id: string) => void }) {
  return <ul className="st-cards">{products.map(p => {
    const st = statusText[p.status];
    const received = Math.max(p.quantity, p.batches.reduce((total, batch) => total + batch.received, 0));
    const max = Math.max(1, ...p.monthly.map(m => m.qty));
    return <li key={p.id}>
      <button type="button" className="st-card" aria-current={open === p.id ? "true" : undefined} onClick={() => onOpen(p.id)} data-testid="stock-product">
        <span className="st-card-head">
          <span className="st-ico" data-status={p.status} aria-hidden="true"><Icon name={stockIcon(p.name, p.unit)} weight="duotone" /></span>
          <span className="st-card-title"><b>{keepUnit(p.name)}</b>
            <span className="st-card-sub"><Tag tone={st.tone}>{st.label}</Tag><small>{!p.live.length ? "все партии израсходованы" : p.batches.length > p.live.length ? `в наличии ${p.live.length} из ${p.batches.length} ${plural(p.batches.length, "партии", "партий", "партий")}` : `${batchesText(p.live.length)} в наличии`}</small></span></span>
        </span>
        <span className="st-card-nums" data-status={p.status}>
          <span><b className="num">{qty(p.quantity)}</b> <small>{unitOf(p.quantity, p.unit)}</small></span>
          <span className="st-card-value num">{p.value ? sum(p.value) : "—"}</span>
        </span>
        {received > 0 && <span className="st-remains" data-status={p.status}>
          <span className="st-remains-track" aria-hidden="true"><i style={{ width: (100 * p.quantity / received) + "%" }} /></span>
          <small>Осталось {qty(p.quantity)} из {qty(received)} {unitOf(received, p.unit)}</small>
        </span>}
        <span className="st-card-facts">
          <span>{p.daysLeft !== null ? <>Хватит на <b>{daysText(p.daysLeft)}</b></> : p.quantity > 0 ? (p.used90 > 0 ? "На сколько хватит — пока мало данных" : "За 90 дней не расходовался") : p.lastUsed ? `Последний расход ${dateText(p.lastUsed)}` : "Не расходовался"}</span>
          {p.nearest && <span>Срок до <b className={until(today, p.nearest) < 0 ? "st-bad" : until(today, p.nearest) <= SOON_DAYS ? "st-warn" : undefined}>{dateText(p.nearest.expiry)}</b></span>}
        </span>
        <span className="st-spark-cap">Расход за 12 месяцев: {(total => `${qty(total)} ${unitOf(total, p.unit)}`)(p.monthly.reduce((a, m) => a + m.qty, 0))}</span>
        <span className="st-spark" aria-label={`Расход по месяцам: ${p.monthly.map(m => m.qty).join(", ")}`}>
          {p.monthly.map(m => <i key={m.month} style={{ height: `${Math.max(m.qty ? 12 : 4, (m.qty / max) * 100)}%` }} data-zero={m.qty ? undefined : ""} />)}
        </span>
        {p.monthly.length > 1 && <span className="st-spark-axis" aria-hidden="true">
          <span>{monthShort(p.monthly[0].month)}</span><span>{monthShort(p.monthly[p.monthly.length - 1].month)}</span>
        </span>}
      </button>
    </li>;
  })}</ul>;
}

/* ---------- вид «Партии»: таблица ---------- */
type SortKey = "expiry" | "name" | "quantity" | "value";
function BatchTable({ batches, today, open, onOpen }: { batches: StockBatch[]; today: string; open: string | null; onOpen: (id: string) => void }) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: "expiry", desc: false });
  const rows = [...batches].sort((a, b) => {
    const empty = (a.quantity <= 0 ? 1 : 0) - (b.quantity <= 0 ? 1 : 0);
    if (empty) return empty;
    const by = sort.key === "name" ? a.name.localeCompare(b.name, "ru") || a.series.localeCompare(b.series)
      : sort.key === "expiry" ? a.expiry.localeCompare(b.expiry) : sort.key === "quantity" ? a.quantity - b.quantity : a.value - b.value;
    return sort.desc ? -by : by;
  });
  const head = (key: SortKey, label: string, num?: boolean) => <th data-num={num || undefined} aria-sort={sort.key === key ? (sort.desc ? "descending" : "ascending") : undefined}>
    <button type="button" onClick={() => setSort(s => ({ key, desc: s.key === key ? !s.desc : false }))}>{label}{sort.key === key && <Icon name={sort.desc ? "sort-down" : "sort-up"} />}</button>
  </th>;
  return <>
    <div className="cl-table-wrap st-table-wrap">
      <table className="cl-table st-table">
        <thead><tr>{head("name", "Препарат и партия")}{head("expiry", "Годен до")}{head("quantity", "Остаток", true)}{head("value", "Стоимость", true)}<th data-num="">Введено</th></tr></thead>
        <tbody>{rows.map(b => {
          const left = until(today, b);
          return <tr key={b.id} aria-selected={open === b.productId || undefined} data-empty={b.quantity <= 0 || undefined}>
            <th scope="row" className="cl-td-name"><button type="button" className="st-row-link" onClick={() => onOpen(b.productId)}>
              <span className="cl-name">{b.name}</span><small>Партия {series(b.series)}</small></button></th>
            <td><span className={left < 0 && b.quantity > 0 ? "st-bad" : left <= SOON_DAYS && b.quantity > 0 ? "st-warn" : undefined}>{dateShort(b.expiry)}</span>
              {b.quantity > 0 && <small>{left < 0 ? "срок истёк" : left === 0 ? "сегодня" : `через ${daysText(left)}`}</small>}</td>
            <td data-num=""><b>{qty(b.quantity)}</b> <span className="cl-muted">из {qty(b.received)}</span><Meter value={b.quantity} max={b.received} /></td>
            <td data-num="">{b.value ? sum(b.value) : <span className="cl-muted">—</span>}<small>по {sum(b.cost)}</small></td>
            <td data-num="">{b.traceCount ? visitsText(b.traceCount) : <span className="cl-muted">—</span>}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    {/* Уже 620 px таблица становится строками. */}
    <ul className="list st-table-fallback">{rows.map(b => <li key={b.id}><BatchRow b={b} today={today} onOpen={onOpen} /></li>)}</ul>
  </>;
}

function Meter({ value, max }: { value: number; max: number }) {
  return <span className="st-meter" aria-hidden="true"><i style={{ width: `${max ? Math.max(0, Math.min(100, (value / max) * 100)) : 0}%` }} /></span>;
}

function BatchRow({ b, today, onOpen }: { b: StockBatch; today: string; onOpen: (id: string) => void }) {
  const left = until(today, b);
  return <button type="button" className="lrow st-batch-row" onClick={() => onOpen(b.productId)} data-empty={b.quantity <= 0 || undefined}>
    <span className="lrow-main">
      <span className="lrow-title">{b.name}</span>
      <span className="lrow-sub">Партия {series(b.series)} · до <span className="nowrap">{dateText(b.expiry)}</span></span>
      <Meter value={b.quantity} max={b.received} />
    </span>
    <span className="lrow-end st-batch-end">
      <b className="num">{qty(b.quantity)} <small>из {qty(b.received)}</small></b>
      {b.quantity > 0 && (left < 0 ? <Tag tone="bad">Срок истёк</Tag> : left <= SOON_DAYS ? <Tag tone="warn">{left === 0 ? "сегодня" : daysText(left)}</Tag> : <small className="cl-muted">{b.value ? sum(b.value) : ""}</small>)}
    </span>
  </button>;
}

/* ---------- вид «Сроки»: партии по сроку годности ---------- */
function ExpiryView({ batches, today, onOpen }: { batches: StockBatch[]; today: string; onOpen: (id: string) => void }) {
  const live = batches.filter(b => b.quantity > 0).sort((a, b) => a.expiry.localeCompare(b.expiry));
  const bands: { id: string; label: string; test: (d: number) => boolean; tone?: "bad" | "warn" }[] = [
    { id: "expired", label: "Срок истёк", test: d => d < 0, tone: "bad" },
    { id: "30", label: "До 30 дней", test: d => d >= 0 && d <= 30, tone: "warn" },
    { id: "90", label: "31–90 дней", test: d => d > 30 && d <= 90, tone: "warn" },
    { id: "180", label: "3–6 месяцев", test: d => d > 90 && d <= 182 },
    { id: "later", label: "Позже", test: d => d > 182 },
  ];
  if (!live.length) return <Empty icon="clock" title="Партий с остатком нет.">Сроки показываются только у партий, которые ещё лежат на складе.</Empty>;
  return <div className="st-bands">{bands.map(band => {
    const rows = live.filter(b => band.test(until(today, b)));
    if (!rows.length) return null;
    return <section key={band.id} className="st-band" data-tone={band.tone}>
      <h3 className="cl-group-head">{band.label}<span className="count">{rows.length}</span>
        <span className="st-band-sum">{sum(rows.reduce((a, b) => a + b.value, 0))}</span></h3>
      <ul className="list">{rows.map(b => <li key={b.id}><BatchRow b={b} today={today} onOpen={onOpen} /></li>)}</ul>
    </section>;
  })}</div>;
}

/* ---------- вид «Движения»: лента по дням ---------- */
function MovesView({ moves }: { moves: StockMove[] }) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(100);
  const recent = moves.slice(0, 30), older = moves.slice(30);
  const row = (m: StockMove) => <Movement key={m.id} m={m} />;
  return <section className="card st-moves" aria-label="Движения по партиям">
    <p className="small muted st-moves-note"><Icon name="lock" />Записи не удаляются: ошибка исправляется обратной записью.</p>
    <DayGroups items={recent} dayLabel={dateText} countLabel={operationsText} row={row} />
    {older.length > 0 && <details className="disclosure disclosure-quiet st-more" onToggle={event => setOpen(event.currentTarget.open)}><summary>Раньше: ещё {older.length}</summary>
      {(open || older.length <= 100) && <DayGroups items={older.slice(0, limit)} dayLabel={dateText} countLabel={operationsText} row={row} />}
      <MoreRows remaining={open ? older.length - limit : 0} show={() => setLimit(limit + 100)} />
    </details>}
  </section>;
}

function Movement({ m }: { m: StockMove }) {
  const kind = m.reversal ? "Обратная запись" : m.kind === "count" ? "Инвентаризация" : m.kind === "loss" ? "Потери" : m.delta > 0 ? "Приход" : "Списание";
  return <li className="entry">
    <div className="entry-row">
      <Tag tone={m.reversal ? "outline" : m.delta > 0 ? "good" : "neutral"}>{kind}</Tag>
      <span className="entry-date">{m.client && m.clientId ? <Link prefetch={false} href={`/cabinet/clients/${m.clientId}`}>{m.client}</Link> : ""}</span>
      <b className="entry-sum">{m.amount < 0 ? "−" : ""}{sum(Math.abs(m.amount))}</b>
    </div>
    <p className="small">{m.name} · <span className="nowrap">Партия {series(m.series)}</span> · <span className="nowrap">{m.delta > 0 ? "+" : "−"}{qty(Math.abs(m.delta))} ({m.unit})</span></p>
    {m.reversible ? <ReverseEntry ledger="stock" id={m.id} /> : !m.reversal && <p className="small muted">Исправлено обратной записью.</p>}
  </li>;
}

/* ---------- быстрый просмотр препарата ---------- */
function ProductPeek({ p, today, onClose, bare, requestTrace, traceFailed, retryTrace }: { p: ProductView; today: string; onClose: () => void; requestTrace: () => void; traceFailed: boolean; retryTrace: () => void; bare?: boolean }) {
  const st = statusText[p.status];
  const max = Math.max(1, ...p.monthly.map(m => m.qty));
  const year = p.monthly.reduce((a, m) => a + m.qty, 0);
  const ordered = [...p.batches].sort((a, b) => (a.quantity <= 0 ? 1 : 0) - (b.quantity <= 0 ? 1 : 0) || a.expiry.localeCompare(b.expiry));
  // В листе телефона заголовок и крестик уже есть у самого листа — здесь только статус.
  return <div className={bare ? "st-peek st-peek-bare" : "card cl-peek st-peek"} key={p.id} data-testid="stock-peek">
    {bare ? <p className="st-peek-status"><Tag tone={st.tone}>{st.label}</Tag><span className="cl-muted">единица — {p.unit}</span></p> : <div className="cl-peek-head">
      <span className="st-ico st-ico-lg" data-status={p.status} aria-hidden="true"><Icon name="syringe" /></span>
      <div className="cl-peek-title">
        <h2>{p.name}</h2>
        <p><Tag tone={st.tone}>{st.label}</Tag><span className="cl-muted">единица — {p.unit}</span></p>
      </div>
      <button type="button" className="btn btn-sm btn-ghost cl-peek-close" onClick={onClose} aria-label="Закрыть просмотр"><Icon name="close" /></button>
    </div>}
    <div className="st-peek-actions">
      <a className="btn btn-sm btn-primary" href={`/cabinet/stock?receive=${encodeURIComponent(p.name)}#receive`}><Icon name="plus" />Приход этого препарата</a>
    </div>
    <dl className="cl-facts">
      <div><dt>В наличии</dt><dd>{qty(p.quantity)} {unitOf(p.quantity, p.unit)}</dd></div>
      <div><dt>Стоимость остатка</dt><dd>{p.value ? sum(p.value) : "—"}</dd></div>
      <div><dt>Расход за 30 дней</dt><dd>{p.used30 ? `${qty(p.used30)} ${unitOf(p.used30, p.unit)}` : "—"}</dd></div>
      <div><dt>Хватит примерно</dt><dd>{p.daysLeft !== null ? `на ${daysText(p.daysLeft)}` : "—"}</dd></div>
    </dl>

    <section className="st-peek-block" aria-label="Расход по месяцам">
      <h3 className="small-head">Расход по месяцам <span className="cl-muted">· за год {year} · {p.unit}</span></h3>
      <div className="st-months">
        {p.monthly.map(m => <span key={m.month} className="st-month" title={`${months[Number(m.month.slice(5)) - 1]} ${m.month.slice(0, 4)}: ${m.qty}`}>
          <span className="st-month-bar"><i style={{ height: `${(m.qty / max) * 100}%` }} /></span>
          <small>{months[Number(m.month.slice(5)) - 1]}</small>
          <b className="num">{m.qty || ""}</b>
        </span>)}
      </div>
    </section>

    {p.services.length > 0 && <section className="st-peek-block">
      <h3 className="small-head">В каких услугах</h3>
      <ul className="st-services">{p.services.map(s => <li key={s.name}><span>{s.name}</span><b className="num">{visitsText(s.count)}</b></li>)}</ul>
    </section>}

    <section className="st-peek-block">
      <h3 className="small-head">Партии и кому введены</h3>
      <ul className="st-peek-batches">{ordered.map(b => {
        const left = until(today, b);
        return <li key={b.id} className="st-pb" data-empty={b.quantity <= 0 || undefined}>
          <div className="st-pb-head">
            <b>Партия {series(b.series)}</b>
            {b.quantity <= 0 ? <Tag tone="outline">Израсходована</Tag> : left < 0 ? <Tag tone="bad">Срок истёк</Tag> : left <= SOON_DAYS ? <Tag tone="warn">{daysText(left)} до срока</Tag> : null}
          </div>
          <p className="small muted">До {dateText(b.expiry)} · {sum(b.cost)} за единицу{b.receivedOn ? ` · приход ${dateText(b.receivedOn)}` : ""}</p>
          <div className="st-pb-qty"><span>Осталось <b className="num">{qty(b.quantity)}</b> из {qty(b.received)} · {p.unit}{b.received > b.quantity && <> · списано {qty(b.received - b.quantity)}</>}</span><Meter value={b.quantity} max={b.received} /></div>
          {b.traceCount > 0 ? <BatchTrace b={b} unit={p.unit} requestTrace={requestTrace} traceFailed={traceFailed} retryTrace={retryTrace} /> : <p className="small muted">Ещё никому не вводилась.</p>}
        </li>;
      })}</ul>
    </section>
  </div>;
}

function BatchTrace({ b, unit, requestTrace, traceFailed, retryTrace }: {
  b: StockBatch; unit: string; requestTrace: () => void; traceFailed: boolean; retryTrace: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(100);
  return <details className="st-trace" onToggle={event => {
    setOpen(event.currentTarget.open);
    if (event.currentTarget.open && !b.trace.length) requestTrace();
  }}>
    <summary>Кому введена · {visitsText(b.traceCount)}</summary>
    {!b.trace.length && (traceFailed
      ? <button type="button" className="btn btn-sm" onClick={retryTrace}>Повторить загрузку</button>
      : <p role="status">Загружаем историю партии…</p>)}
    <ul>{(b.traceCount <= 100 || open ? b.trace.slice(0, limit) : []).map(t => <li key={t.visitId}>
      <span className="nowrap">{dateShort(t.day)}</span>
      <Link prefetch={false} href={`/cabinet/clients/${t.clientId}`}>{t.client}</Link>
      <b className="num">{qty(t.qty)} {unitOf(t.qty, unit)}</b>
    </li>)}</ul>
    <MoreRows remaining={open ? b.trace.length - limit : 0} show={() => setLimit(limit + 100)} />
  </details>;
}
