"use client";

import { choiceLabel } from "../../lib/client-choice";

import { PhotoPreview } from "../ui/photo-preview";
import { MoreRows } from "../ui/more-rows";

import "./clients.css";
import Link from "next/link";
import { useCallback, useLayoutEffect, useDeferredValue, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Avatar, Empty, FitMoney, Icon, Input, type IconName } from "../ui";
import { Sheet } from "../ui/pickers";
import { MutationForm } from "../ui/mutation-form";
import { toast } from "../ui/toast";
import { useDirectory } from "./use-directory";
import type { DirectoryPage } from "../../lib/directory-page";
import { unpackClients, type ListClient as ClientSummary } from "../../lib/client-list";

import { dateShort, dateText } from "../../lib/dates";
import { statusHints, statusLabels, statusOrder, type ClientPulse, type ClientStatus } from "../../lib/clients";
import { agoText, clientsText, compactAvg, compactSum, daysText, fullSum, inText, rhythmText, telegramHref, telHref, visitsText, whatsappHref } from "./format";
import { tagClients } from "../../app/cabinet/clients/actions";
import { useCan } from "../../features/tier/client";

import {
  views, segments, segmentHints, segmentSort, sorts, groups, columns, defaultCols, lastRanges, moneyRanges,
  flagList, emptyFilters, PREFS, pick, readState, writeState, filterCount, sameFilters, groupOf, PAGE_SIZE,
  type Col, type View, type Segment, type Sort, type State, type Filters, type Flag,
} from "./directory";

/* ---------- мелкие части ---------- */
export function StatusPill({ status }: { status: ClientStatus }) {
  return <span className="cl-status" data-status={status} title={statusHints[status]}>{statusLabels[status]}</span>;
}

function BalanceTag({ value, full }: { value: string; full?: boolean }) {
  const balance = Number(value);
  if (!balance) return null;
  // D-040: сумма целиком, где помещается; короткая форма — только для сумм от 10 млн (A-025).
  const text = full || Math.abs(balance) < 10_000_000 ? fullSum(Math.abs(balance)) : compactSum(Math.abs(balance));
  // На узком экране слово прячется визуально (остаётся для диктора), вместо него знак: «−950 тыс», «+1 млн».
  return balance < 0
    ? <span className="tag tag-bad cl-bal"><span className="cl-bal-word">Долг </span><span><span className="cl-bal-sign" aria-hidden="true">−</span>{text}</span></span>
    : <span className="tag tag-accent cl-bal"><span className="cl-bal-word">Аванс </span><span><span className="cl-bal-sign" aria-hidden="true">+</span>{text}</span></span>;
}

function Flags({ c }: { c: ClientSummary }) {
  return <span className="cl-flags">
    {c.contraindications && <span className="cl-flag cl-flag-warn" title={`Противопоказания: ${c.contraindications}`}><Icon name="shield" label="Есть противопоказания" /></span>}
    {c.agreementsOpen > 0 && <span className="cl-flag" title={c.agreementNote ?? "Есть договорённость"}><Icon name="agreement" label="Есть договорённость" /></span>}
    {c.birthdayIn !== null && c.birthdayIn <= 14 && <span className="cl-flag cl-flag-accent" title={`День рождения ${inText(c.birthdayIn)}`}><Icon name="sparkle" label={`День рождения ${inText(c.birthdayIn)}`} /></span>}
  </span>;
}

function secondLine(c: ClientSummary, seg: Segment) {
  if (seg === "booked" && c.nextDay) return `Запись ${dateText(c.nextDay)}, ${c.nextTime}${c.nextService ? ` · ${c.nextService}` : ""}`;
  if (seg === "birthday" && c.birthdayIn !== null && c.birthday) return `День рождения ${dateText("2000" + c.birthday.slice(4)).replace(/ 2000$/, "")} · ${inText(c.birthdayIn)}`;
  // Коротко, чтобы причина помещалась на телефоне: «Без визита 27 дней · обычно 19 дн.».
  if ((seg === "due" || seg === "lost") && c.daysSince !== null)
    return `${daysText(c.daysSince)} без визита`;
  if (c.nextDay) return `Запись ${dateText(c.nextDay)} · ${visitsText(c.visits)}`;
  if (!c.last) return "Новый клиент · визитов ещё не было";
  return `${dateText(c.last)} · ${visitsText(c.visits)}`;
}

/* ---------- компонент ---------- */
export function ClientsWorkspace({ rows, pulse, first, tags, initial }: {
  rows: Parameters<typeof unpackClients>[0]; pulse: ClientPulse; first: DirectoryPage | null; tags: string[];
  initial: Record<string, string | undefined>;
}) {
  const [state, setState] = useState<State>(() => readState(initial));
  const [open, setOpen] = useState<string | null>(initial.open ?? null);
  const [sheet, setSheet] = useState<"" | "filters" | "display" | "tag">("");
  // У листов есть явная кнопка подтверждения. Любой другой способ закрытия отменяет черновик.
  const [draft, setDraft] = useState(state);
  const [widths,setWidths]=useState<Partial<Record<Col,number>>>({});
  const [draftWidths,setDraftWidths]=useState(widths);
  useEffect(()=>{
    try {
      const data=JSON.parse(localStorage.getItem("glow.clients.widths")??"{}");
      const valid:Partial<Record<Col,number>>={};
      for(const col of columns) if(Number.isInteger(data[col.id]) && data[col.id]>=110 && data[col.id]<=420) valid[col.id]=data[col.id];
      setWidths(valid);
    } catch { /* При выключенном хранилище используем автоширину. */ }
  },[]);
  function reorder(i:number,delta:number){
    const list=[...draft.cols];
    const to=i+delta;
    if(to<0||to>=list.length)return;
    [list[to],list[i]]=[list[i],list[to]];
    setDraft(current=>({...current,cols:list}));
  }
  function beginSheet(kind: "filters" | "display") {
    setDraft(state);
    setDraftWidths(widths);
    setSheet(kind);
  }
  const editDraft = (part: Partial<State>) => setDraft(current => ({ ...current, ...part }));
  const editFilters = (part: Partial<Filters>) => setDraft(current => ({ ...current, f: { ...current.f, ...part } }));
  const draftSort = draft.sort || segmentSort[draft.seg] || "name";
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [wide, setWide] = useState(false);
  const search = useRef<HTMLInputElement>(null);
  const [moreSegs, setMoreSegs] = useState(false);
  const query = useDeferredValue(state.q.trim());
  const clearSelection = useCallback(() => {
    setOpen(null);
    setPicked(current => current.size ? new Set() : current);
  }, []);
  const patch = useCallback((next: Partial<State>) => {
    if ("q" in next || "seg" in next || "f" in next) clearSelection();
    if (next.view === "board" || next.view === "gallery") {
      setSelecting(false);
      clearSelection();
    }
    setState(current => ({ ...current, ...next }));
  }, [clearSelection]);
  // The server-rendered field may already contain the first paste before hydration.
  useLayoutEffect(()=>{
    const current=search.current;
    if(current && current.value!==current.defaultValue)patch({q:current.value});
  },[patch]);
  const patchFilters = (next: Partial<Filters>) => {
    clearSelection();
    setState(current => ({ ...current, f: { ...current.f, ...next } }));
  };

  // Вид помнится на устройстве: если в адресе вида нет — берём сохранённый.
  // Пока сохранённый вид не прочитан, не записываем — иначе вид по умолчанию затрёт выбор.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current) return;
    restored.current = true;
    if (initial.view || initial.cols !== undefined || initial.dense) return;
    try {
      const saved = JSON.parse(localStorage.getItem(PREFS) ?? "null") as Partial<State> | null;
      if (saved) setState(current => ({ ...current, view: pick(saved.view, views, current.view),
        cols: Array.isArray(saved.cols) ? saved.cols.filter((col): col is Col => columns.some(item => item.id === col)) : current.cols,
        dense: Boolean(saved.dense) }));
    } catch { /* закрытый режим */ }
  }, [initial.view, initial.cols, initial.dense]);
  const firstWrite = useRef(true);
  useEffect(() => {
    if (firstWrite.current) { firstWrite.current = false; return; }
    try { localStorage.setItem(PREFS, JSON.stringify({ view: state.view, cols: state.cols, dense: state.dense })); } catch { /* закрытый режим */ }
    const next = writeState(state, wide ? open : null);
    if (next !== window.location.search.slice(1)) window.history.replaceState(window.history.state, "", next ? `?${next}` : window.location.pathname);
  }, [state, open, wide]);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1100px)");
    const sync = () => setWide(media.matches);
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  // «/» — к поиску, Esc — закрыть просмотр и выбор.
  useEffect(() => {
    function keys(event: KeyboardEvent) {
      const target = event.target as HTMLElement;
      const typing = target.closest("input, textarea, select, [contenteditable]");
      if (event.key === "/" && !typing && !document.querySelector('[aria-modal="true"]')) { event.preventDefault(); search.current?.focus(); }
      if (event.key === "Escape" && !typing && !document.querySelector(".sheet-layer")) { setOpen(null); setSelecting(false); setPicked(new Set()); }
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);

  const canViews = useCan("clientViews");
  const view: View = !canViews && (state.view === "table" || state.view === "board") ? "list" : state.view;
  const effective = useMemo(() => ({ ...state, view, q: query }), [state, view, query]);
  const directory = useDirectory(first, rows, effective, selecting,
    sheet === "filters" ? { ...effective, f: draft.f } : null, clearSelection);
  const { rows: shown, total, counts, options, previewCount, sizes, contacts } = directory;
  const selectedIds = useMemo(() => contacts.map(c => c.id), [contacts]);
  const waiting = directory.pending || query !== state.q.trim();
  const remaining = (view === "gallery" ? sizes.gallery : total) - shown.length;
  const shownSegs = segments.filter(s => s.id === "all" || counts[s.id] > 0 || state.seg === s.id);
  // Выбранный сегмент не скрывается, в счётчик «Ещё» входят только остальные.
  const hiddenCount = (limit: number) => shownSegs.slice(limit).filter(item => item.id !== state.seg).length;
  const sort: Sort = state.sort || segmentSort[state.seg] || "name";
  const grouped = useMemo(() => {
    if (state.group === "none") return [{ key: "", label: "", rows: shown, size: total }];
    const map = new Map<string, { key: string; label: string; rows: ClientSummary[] }>();
    for (const c of shown) {
      const [key, label] = groupOf(state.group, c);
      if (!map.has(key)) map.set(key, { key, label, rows: [] });
      map.get(key)!.rows.push(c);
    }
    return [...map.values()].map(group => ({ ...group, size: sizes[group.key] ?? group.rows.length }));
  }, [shown, state.group, sizes, total]);

  const shownViews = canViews ? views : views.filter(item => item.id !== "table" && item.id !== "board");
  // На ноутбуке: у карточек — колонка справа, у таблицы — выезжающая панель поверх, чтобы колонкам хватало места.
  const peekMode = !wide ? null : view === "list" ? "side" : view === "table" ? "drawer" : null;
  // Список слева — карточка справа (книга v8, гл. 40): у карточек колонка справа не пустует, сразу открыт первый клиент.
  const shownId = (open && (directory.preview?.id === open || shown.some(c => c.id === open)) ? open : null) ?? (peekMode === "side" ? shown[0]?.id ?? null : null);
  const openClient = shownId ? shown.find(c => c.id === shownId) ?? directory.preview : null;
  const peekable = peekMode !== null;
  const order = useMemo(()=>grouped.flatMap(group=>group.rows.map(row=>row.id)),[grouped]);
  const position=shownId ? order.indexOf(shownId) : -1;
  function stepClient(delta:number) {
    const id=order[position+delta];
    if(!id || position<0)return;
    setOpen(id);
    requestAnimationFrame(()=>{
      const link=document.querySelector<HTMLElement>(`.cl-main a[href="/cabinet/clients/${id}"]`);
      link?.scrollIntoView({block:"nearest",inline:"nearest"});
      document.querySelector(".cl-aside, .cl-drawer")?.scrollTo(0,0);
    });
  }
  const paging=position>=0 && order.length>1 ? <div className="cl-paging" role="group" aria-label="Переключение клиентов">
    <button type="button" className="icon-btn" disabled={position===0} aria-label="Предыдущий клиент" onClick={()=>stepClient(-1)}><Icon name="chevron-left"/></button>
    <span aria-live="polite">{position+1} из {order.length}{order.length<total?" загруженных":""}</span>
    <button type="button" className="icon-btn" disabled={position+1===order.length} aria-label="Следующий клиент" onClick={()=>stepClient(1)}><Icon name="chevron-right"/></button>
  </div>:null;
  const nFilters = filterCount(state.f);
  function applyFilters() {
    if (!sameFilters(state.f, draft.f)) patch({ f: draft.f });
    setSheet("");
  }
  function applyDisplay() {
    const { sort, desc, group, dense, cols } = draft;
    const normalized=Object.fromEntries(Object.entries(draftWidths).filter(([,n])=>Number.isFinite(n))
      .map(([id,n])=>[id,Math.max(110,Math.min(420,Math.round(n!)))]));
    setWidths(normalized);
    try {localStorage.setItem("glow.clients.widths",JSON.stringify(normalized))} catch {}
    patch({ sort, desc, group, dense, cols });
    setSheet("");
  }
  const balanceMode = state.f.money || state.seg;
  const showBalance = total > 0 && (balanceMode === "debt" || balanceMode === "advance");

  // При возврате из карточки восстанавливаем страницу и видимую строку.
  // Не сохраняем поисковую строку, контакты или содержимое карточек.
  const [returnTo, setReturnTo] = useState<{ id: string; top: number; loaded: number } | null>(null);
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("glow.clients.return");
      if (!raw) return;
      sessionStorage.removeItem("glow.clients.return");
      const item = JSON.parse(raw);
      if (item.revision === first?.revision && typeof item.id === "string" && /^[a-f0-9-]{36}$/i.test(item.id)
        && Number.isFinite(item.top) && Number.isInteger(item.loaded)) setReturnTo(item);
    } catch { /* закрытый режим */ }
  }, [first]);
  useEffect(() => {
    if (!returnTo || waiting || directory.loading) return;
    if (directory.changed || directory.failed) { setReturnTo(null); return; }
    const target = [...document.querySelectorAll<HTMLElement>(`.cl-main a[href="/cabinet/clients/${returnTo.id}"]`)]
      .find(node => node.getClientRects().length > 0);
    if (!target && first && shown.length < Math.min(total,returnTo.loaded) && (view==="list" || view==="table")) {
      directory.loadMore();
      return;
    }
    if (target) {
      const top = returnTo.top;
      requestAnimationFrame(() => {
        if (!target.isConnected) return;
        const table = target.closest<HTMLElement>(".cl-table-wrap");
        if (table) table.scrollTop += target.getBoundingClientRect().top - top;
        window.scrollBy(0, target.getBoundingClientRect().top - top);
        target.focus({preventScroll:true});
      });
    }
    setReturnTo(null);
  }, [returnTo, waiting, directory, first, shown.length, total, view]);

  function rowClick(event: MouseEvent, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    if (selecting) { event.preventDefault(); toggle(id); return; }
    // На ноутбуке первое нажатие показывает клиента справа, второе — открывает карточку.
    if (peekable && shownId !== id) { event.preventDefault(); setOpen(id); return; }
    try {
      sessionStorage.setItem("glow.clients.return",JSON.stringify({
        id, top: event.currentTarget.getBoundingClientRect().top, loaded: shown.length, revision: first?.revision,
      }));
    } catch { /* закрытый режим */ }
  }
  function toggle(id: string) {
    setPicked(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }
  function copyPhones() {
    const lines = contacts.filter(c => picked.has(c.id) && c.phone).map(c => `${c.name}\t${c.phone}`);
    if (!lines.length) { toast("У выбранных клиентов нет телефонов."); return; }
    if (!navigator.clipboard?.writeText) { toast("В этом браузере копирование недоступно."); return; }
    navigator.clipboard.writeText(lines.join("\n")).then(
      () => toast(`Скопировано телефонов: ${lines.length}`),
      () => toast("Не удалось скопировать. Проверьте доступ к буферу обмена."));
  }
  const reset = () => { patch({ f: emptyFilters, q: "", seg: "all" }); };

  const tiles: { id: string; label: string; value: ReactNode; note: string; seg?: Segment; trend?: number | null }[] = [
    { id: "total", label: "Всего клиентов", value: String(pulse.total), note: pulse.noVisits ? `ещё не были: ${pulse.noVisits}` : "все уже приходили" },
    { id: "new", label: "Новые за 30 дней", value: String(pulse.newNow), note: `до этого ${pulse.newBefore}`, trend: pulse.newNow - pulse.newBefore },
    { id: "returned", label: "Вернулись за 30 дней", value: String(pulse.returnedNow), note: `до этого ${pulse.returnedBefore}`, trend: pulse.returnedNow - pulse.returnedBefore },
    { id: "check", label: "Средний чек, 30 дней", value: pulse.checkNow ? <FitMoney value={pulse.checkNow} /> : "—",
      note: pulse.checkBefore ? `до этого ${compactAvg(pulse.checkBefore)}` : "сравнить не с чем",
      trend: pulse.checkNow && pulse.checkBefore ? pulse.checkNow - pulse.checkBefore : null },
    // «Пора написать» плиткой повторяла чип «Пора написать N» и строку в подвале списка (круг 8, K) — осталась в чипе.
  ];

  const pageUrl = () => `/cabinet/clients${typeof window === "undefined" ? "" : window.location.search}`;

  // Пустая база (V-011, A-026, A-027): без плиток, поиска и чипов — одно пустое состояние со своим действием.
  if (pulse.total === 0) return <div className="cl-root">
    <Empty icon="clients" title="Пока никого." action={<a className="btn" href="#new-client"><Icon name="plus" />Добавить клиента</a>}>
      Добавьте первого клиента или запишите его на «Сегодня» — карточка создастся сама.
    </Empty>
  </div>;
  return <div className="cl-root" data-dense={state.dense || undefined}>
    {/* Сводка над списком: последние 30 дней против 30 дней до них. */}
    <div className="cl-pulse" role="list" aria-label="Сводка по клиентам">
      {tiles.map(tile => {
        const body = <>
          <span className="cl-pulse-label">{tile.label}</span>
          <b className="cl-pulse-value">{tile.value}</b>
          <span className="cl-pulse-note">
            {tile.trend ? <span className="cl-trend" data-dir={tile.trend > 0 ? "up" : "down"}><Icon name={tile.trend > 0 ? "arrow-up-right" : "arrow-down-right"} /></span> : null}
            {tile.note}
          </span>
        </>;
        return <div role="listitem" key={tile.id} className="cl-pulse-cell">
          {tile.seg ? <button type="button" className="cl-pulse-tile is-action" aria-pressed={state.seg === tile.seg}
            onClick={() => patch({ seg: state.seg === tile.seg ? "all" : tile.seg })}>{body}</button>
            : <div className="cl-pulse-tile">{body}</div>}
        </div>;
      })}
    </div>

    {/* Панель: поиск, виды, фильтры, параметры вида, выбор нескольких. */}
    <div className="cl-toolbar">
      <div className="search cl-search">
        <Icon name="search" />
        <input ref={search} type="search" value={state.q} onChange={event => patch({ q: event.target.value })}
          placeholder="Поиск" aria-label="Поиск клиента" autoComplete="off" enterKeyHint="search" />
        <kbd className="cl-kbd" aria-hidden="true">/</kbd>
      </div>
      {/* До подключения React переход выполняет сам браузер, с тем же набором фильтров. */}
      <form method="get" action="/cabinet/clients" className="cl-views" role="group" aria-label="Вид списка">
        {shownViews.map(item => <button key={item.id} type="submit" name="view" value={item.id} className="cl-view" aria-pressed={view === item.id}
          onClick={event => { event.preventDefault(); patch({ view: item.id }); }} title={item.label} aria-label={item.label}>
          <Icon name={item.icon} /><span>{item.label}</span>
        </button>)}
        {Array.from(new URLSearchParams(writeState({ ...state, view: "list" }, open)), ([name, value]) =>
          <input key={name} type="hidden" name={name} value={value} />)}
      </form>
      <div className="cl-tools">
        <button type="button" className="btn btn-sm btn-quiet cl-density-toggle" aria-label="Плотные строки" title="Плотные строки"
          aria-pressed={state.dense} onClick={()=>patch({dense:!state.dense})}><Icon name="density" /></button>
        <button type="button" className="btn btn-sm btn-quiet" onClick={() => beginSheet("filters")} aria-haspopup="dialog" aria-label={`Фильтры${nFilters ? `: ${nFilters}` : ""}`}>
          <Icon name="filter" /><span className="cl-tool-label">Фильтры</span>{nFilters ? <span className="count count-accent">{nFilters}</span> : null}
        </button>
        <button type="button" className="btn btn-sm btn-quiet" onClick={() => beginSheet("display")} aria-haspopup="dialog" aria-label="Вид: порядок, группы, колонки">
          <Icon name="settings" /><span className="cl-tool-label">Вид</span>
        </button>
        <button type="button" className="btn btn-sm btn-quiet" aria-pressed={selecting} aria-label={selecting ? "Закончить выбор" : "Выбрать несколько"}
          onClick={() => {
            if (!selecting && (view === "board" || view === "gallery")) patch({ view: "list" });
            setSelecting(!selecting); setPicked(new Set());
          }}>
          <Icon name={selecting ? "close" : "check"} /><span className="cl-tool-label">{selecting ? "Готово" : "Выбрать"}</span>
        </button>
      </div>
      <div className="cl-segments cl-toolbar-segments" role="group" aria-label="Сегменты" data-more={moreSegs || undefined}>
        {shownSegs.map(s => <button key={s.id} type="button" className="chip"
          aria-pressed={state.seg === s.id} data-seg={s.id} onClick={() => patch({ seg: s.id })}>
          {s.id === "due" ? <span><span className="cl-due-prefix">Пора </span><span className="cl-due-verb">написать</span></span> : s.label} <span className="count">{counts[s.id]}</span>
        </button>)}
        {[3, 4, 6].map(limit => hiddenCount(limit) > 0 && <button key={limit} type="button" className="chip cl-seg-more"
          data-limit={limit} aria-expanded={moreSegs} onClick={() => setMoreSegs(!moreSegs)}>
          <span>{moreSegs ? "Свернуть" : `Ещё ${hiddenCount(limit)}`}</span><Icon name={moreSegs ? "chevron-up" : "chevron-down"} />
        </button>)}
      </div>
    </div>



    {!waiting && (nFilters > 0 || segmentHints[state.seg] || query) && <div className="cl-context">
      {showBalance
        ? <p className="cl-hint cl-balance-summary" role="status">
            <span>{balanceMode === "debt" ? "Долг" : "Аванс"} по списку</span>
            <b>{fullSum(Math.abs(directory.balance))}</b>
          </p>
        : segmentHints[state.seg] && <p className="cl-hint"><Icon name="info" />{segmentHints[state.seg]}</p>}
      {(nFilters > 0 || query) && <div className="cl-active">
        <span>{clientsText(total)}</span>
        {query && <button type="button" className="cl-pill" aria-label="Очистить поиск" onClick={() => patch({ q: "" })}><span>«{query}»</span><Icon name="close" /></button>}
        {state.f.source.map(v => <button key={"s" + v} type="button" className="cl-pill" onClick={() => patchFilters({ source: state.f.source.filter(x => x !== v) })}>{v}<Icon name="close" /></button>)}
        {state.f.tag.map(v => <button key={"t" + v} type="button" className="cl-pill" onClick={() => patchFilters({ tag: state.f.tag.filter(x => x !== v) })}><Icon name="tag" />{v}<Icon name="close" /></button>)}
        {state.f.service.map(v => <button key={"v" + v} type="button" className="cl-pill" onClick={() => patchFilters({ service: state.f.service.filter(x => x !== v) })}>{v}<Icon name="close" /></button>)}
        {state.f.last && <button type="button" className="cl-pill" onClick={() => patchFilters({ last: "" })}>Визит: {lastRanges.find(r => r.id === state.f.last)?.label.toLowerCase()}<Icon name="close" /></button>}
        {state.f.money && <button type="button" className="cl-pill" onClick={() => patchFilters({ money: "" })}>{moneyRanges.find(r => r.id === state.f.money)?.label}<Icon name="close" /></button>}
        {state.f.flags.map(v => <button key={v} type="button" className="cl-pill" onClick={() => patchFilters({ flags: state.f.flags.filter(x => x !== v) })}>{flagList.find(x => x.id === v)?.label}<Icon name="close" /></button>)}
        {total > 0 && <button type="button" className="cl-reset" onClick={reset}>Сбросить всё</button>}
      </div>}
    </div>}

    {directory.failed && <p className="directory-warning" role="alert">Не удалось загрузить список. <button className="btn btn-sm" onClick={directory.retry}>Повторить</button></p>}
    {directory.changed && !waiting && <p role="status">Список изменился. Показываем первую страницу, выбор сброшен.</p>}
    {waiting && !directory.failed && <p role="status">Обновляем список…</p>}
    {!waiting && <div className="cl-body" data-peek={(peekMode === "side" && openClient) || undefined}>
      <section className="cl-main" aria-label="Все клиенты" data-view={view}>
        {total === 0 ? <Empty icon="search" title={pulse.total ? "Никого не нашли." : "Пока никого."}
          action={pulse.total ? <button type="button" className="btn btn-sm" onClick={reset}>Сбросить отбор</button> : undefined}>
          {pulse.total ? "Проверьте написание или ослабьте фильтры." : "Запишите клиента на «Сегодня» — карточка создастся сама. Или нажмите «Новый клиент» вверху."}
        </Empty>
          : view === "table" ? <>
            <ClientTable widths={widths} remote={!!first} ids={selectedIds} rows={grouped} state={state} sort={sort} open={open} selecting={selecting} picked={picked}
              onSort={id => patch(nextOrder(state, sort, id))}
              onPick={toggle} onPickAll={ids => setPicked(current => ids.every(id => current.has(id)) ? new Set() : new Set(ids))}
              onRow={rowClick} />
          </>
          : view === "board" ? <ClientBoard clients={shown} totals={sizes} load={first ? directory.loadMore : undefined} busy={directory.loading} />
          : view === "gallery" ? <ClientGallery clients={shown} without={total - sizes.gallery} remote={!!first} />
          : <ClientCards pageSize={first ? undefined : wide ? 15 : shown.length > 100 ? 50 : undefined} groups={grouped} seg={state.seg} open={shownId} selecting={selecting} picked={picked} onRow={rowClick} />}
        {first && view !== "board" && !directory.loading && remaining > 0 &&
          <MoreRows remaining={remaining} step={PAGE_SIZE} automatic={false} show={() => directory.loadMore()} />}
        {directory.loading && !directory.failed && <p role="status">Загружаем ещё…</p>}
      </section>
      {peekMode === "side" && openClient && <aside className="cl-aside" aria-label={`Клиент: ${openClient.name}`}>
        <ClientPeek paging={paging} c={openClient} />
      </aside>}
    </div>}
    {!waiting && peekMode === "drawer" && openClient && <aside className="cl-drawer" aria-label={`Клиент: ${openClient.name}`}>
      <ClientPeek paging={paging} c={openClient} onClose={() => setOpen(null)} />
    </aside>}

    {selecting && !waiting && <div className="cl-bulk" role="region" aria-label="Действия с выбранными">
      <span className="cl-bulk-count" role="status"><span>Выбрано </span><b>{picked.size}</b> из {total}</span>
      <button type="button" className="btn btn-sm btn-quiet" disabled={!shown.length}
        onClick={() => setPicked(picked.size === total ? new Set() : new Set(selectedIds))}>
        {picked.size && picked.size === total ? "Снять" : "Все"}
      </button>
      <button type="button" className="btn btn-sm btn-quiet" disabled={!picked.size} onClick={() => setSheet("tag")}><Icon name="tag" />Метка</button>
      <button type="button" className="btn btn-sm btn-quiet" disabled={!picked.size} onClick={copyPhones} aria-label="Скопировать телефоны" title="Скопировать телефоны"><Icon name="copy" /><span>Телефоны</span></button>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => { setSelecting(false); setPicked(new Set()); }} aria-label="Закончить выбор"><Icon name="close" /></button>
    </div>}

    <Sheet open={sheet === "filters"} onClose={() => setSheet("")} title="Фильтры">
      <div className="cl-sheet">
        <FilterGroup title="Последний визит">
          {lastRanges.map(r => <button key={r.id} type="button" className="chip" aria-pressed={draft.f.last === r.id} onClick={() => editFilters({ last: r.id })}>{r.label}</button>)}
        </FilterGroup>
        <FilterGroup title="Расчёты">
          {moneyRanges.map(r => <button key={r.id} type="button" className="chip" aria-pressed={draft.f.money === r.id} onClick={() => editFilters({ money: r.id })}>{r.label}</button>)}
        </FilterGroup>
        <FilterGroup title="Метки" empty="Меток пока нет. Их ставят в карточке клиента или здесь, выбрав нескольких.">
          {tags.map(tag => <MultiChip key={tag} value={tag} list={draft.f.tag} set={next => editFilters({ tag: next })} icon="tag" />)}
        </FilterGroup>
        <FilterGroup title="Услуги, которые делали">
          {options.services.map(v => <MultiChip key={v} value={v} list={draft.f.service} set={next => editFilters({ service: next })} />)}
        </FilterGroup>
        <FilterGroup title="Откуда пришли">
          {options.sources.map(v => <MultiChip key={v} value={v} list={draft.f.source} set={next => editFilters({ source: next })} />)}
        </FilterGroup>
        <FilterGroup title="Ещё">
          {flagList.map(v => <MultiChip key={v.id} value={v.id} label={v.label} list={draft.f.flags} set={next => editFilters({ flags: next as Flag[] })} />)}
        </FilterGroup>
        <div className="cl-sheet-foot">
          <button type="button" className="btn" onClick={() => editDraft({ f: emptyFilters })} disabled={!filterCount(draft.f)}>Сбросить</button>
          <button type="button" className="btn btn-primary" onClick={applyFilters}>{previewCount == null ? "Показать результаты" : `Показать ${clientsText(previewCount)}`}</button>
        </div>
      </div>
    </Sheet>

    <Sheet open={sheet === "display"} onClose={() => setSheet("")} title="Вид списка">
      <div className="cl-sheet">
        <FilterGroup title="Порядок">
          {sorts.map(s => <button key={s.id} type="button" className="chip" aria-pressed={draftSort === s.id} onClick={() => editDraft({ sort: s.id, desc: false })}>{s.label}</button>)}
          <button type="button" className="chip" aria-pressed={draft.desc} onClick={() => editDraft({ desc: !draft.desc })}><Icon name={draft.desc ? "sort-up" : "sort-down"} />Обратный</button>
        </FilterGroup>
        <FilterGroup title="Группы">
          {groups.map(g => <button key={g.id} type="button" className="chip" aria-pressed={draft.group === g.id} onClick={() => editDraft({ group: g.id })}>{g.label}</button>)}
        </FilterGroup>
        <FilterGroup title="Плотность">
          <button type="button" className="chip" aria-pressed={!draft.dense} onClick={() => editDraft({ dense: false })}>Свободно</button>
          <button type="button" className="chip" aria-pressed={draft.dense} onClick={() => editDraft({ dense: true })}><Icon name="density" />Плотно</button>
        </FilterGroup>
        <FilterGroup title="Колонки таблицы">
          {columns.map(col => <MultiChip key={col.id} value={col.id} label={col.label} list={draft.cols}
            set={next => editDraft({ cols: [...new Set(next as Col[])] })} />)}
        </FilterGroup>
        {draft.cols.length>0 && <details className="disclosure cl-column-settings">
          <summary>Порядок и ширина колонок</summary>
          <p className="field-hint">Задайте минимальную ширину в пикселях для компьютера. Пустое поле — автоматически.</p>
          {draft.cols.map((id,i)=>{
            const label=columns.find(c=>c.id===id)!.label;
            return <div key={id}>
              <span>{label}</span>
              <input type="number" className="input" min={110} max={420} step={10} placeholder="Авто"
                aria-label={`Ширина · ${label}`} value={draftWidths[id]??""}
                onChange={e=>setDraftWidths({...draftWidths,[id]:e.target.value?Number(e.target.value):undefined})}
                onBlur={()=>{const value=draftWidths[id];if(value!==undefined)setDraftWidths({...draftWidths,[id]:Math.max(110,Math.min(420,Math.round(value)))})}}/>
              <button type="button" className="icon-btn" aria-label={`Левее · ${label}`} disabled={!i} onClick={()=>reorder(i,-1)}><Icon name="chevron-up"/></button>
              <button type="button" className="icon-btn" aria-label={`Правее · ${label}`} disabled={i===draft.cols.length-1} onClick={()=>reorder(i,1)}><Icon name="chevron-down"/></button>
            </div>;
          })}
        </details>}
        <div className="cl-sheet-foot">
          <button type="button" className="btn" onClick={() => {setDraftWidths({});editDraft({sort:"",desc:false,group:"none",dense:false,cols:defaultCols})}}>Как было</button>
          <button type="button" className="btn btn-primary" onClick={applyDisplay}>Готово</button>
        </div>
      </div>
    </Sheet>

    <Sheet open={sheet === "tag"} onClose={() => setSheet("")} title={`Метка для ${picked.size} ${picked.size % 10 === 1 && picked.size % 100 !== 11 ? "клиента" : "клиентов"}`}>
      <TagForm ids={[...picked]} tags={tags} back={pageUrl()} />
    </Sheet>

    {/* Подсказка «N ждут сообщения» внизу списка повторяла чип «Пора написать N» (круги 8 и 9, K) — убрана. */}
  </div>;
}

function FilterGroup({ title, children, empty }: { title: string; children: ReactNode; empty?: string }) {
  const has = Array.isArray(children) ? children.some(Boolean) : Boolean(children);
  return <fieldset className="cl-fgroup">
    <legend>{title}</legend>
    {has ? <div className="chips">{children}</div> : <p className="cl-muted">{empty}</p>}
  </fieldset>;
}

function MultiChip({ value, label, list, set, icon }: { value: string; label?: string; list: string[]; set: (next: string[]) => void; icon?: IconName }) {
  const on = list.includes(value);
  return <button type="button" className="chip" aria-pressed={on} onClick={() => set(on ? list.filter(x => x !== value) : [...list, value])}>
    {on ? <Icon name="check" /> : icon ? <Icon name={icon} /> : null}{label ?? value}
  </button>;
}

function TagForm({ ids, tags, back }: { ids: string[]; tags: string[]; back: string }) {
  const [mode, setMode] = useState<"add" | "remove">("add");
  const [value, setValue] = useState("");
  return <div className="cl-sheet">
    <MutationForm save={tagClients} submit={mode === "add" ? "Поставить метку" : "Снять метку"} variant="primary" icon="tag" block
      done={mode === "add" ? "Метка поставлена" : "Метка снята"}>
      <input type="hidden" name="ids" value={ids.join(",")} />
      <input type="hidden" name="back" value={back} />
      <input type="hidden" name="mode" value={mode} />
      <div className="chips" role="group" aria-label="Действие">
        <button type="button" className="chip" aria-pressed={mode === "add"} onClick={() => setMode("add")}>Поставить</button>
        <button type="button" className="chip" aria-pressed={mode === "remove"} onClick={() => setMode("remove")}>Снять</button>
      </div>
      <Input label="Метка" name="tag" value={value} onChange={event => setValue(event.target.value)} maxLength={32} required list="cl-tag-options" autoComplete="off" placeholder="Например, VIP" />
      <datalist id="cl-tag-options">{tags.map(tag => <option key={tag} value={tag} />)}</datalist>
      {tags.length > 0 && <div className="chips">{tags.slice(0, 10).map(tag => <button key={tag} type="button" className="chip" aria-pressed={value === tag} onClick={() => setValue(tag)}><Icon name="tag" />{tag}</button>)}</div>}
    </MutationForm>
  </div>;
}

/* ---------- вид «Карточки» ---------- */
function ClientCards({ groups, seg, open, selecting, picked, onRow, pageSize }: {
  pageSize?: number; groups: { key: string; label: string; rows: ClientSummary[]; size: number }[]; seg: Segment; open: string | null;
  selecting: boolean; picked: Set<string>; onRow: (event: MouseEvent, id: string) => void;
}) {
  const [limit, setLimit] = useState(15);
  useEffect(() => { setLimit(pageSize ?? 15); }, [groups, pageSize]);
  const total = groups.reduce((n, group) => n + group.rows.length, 0);
  const selectedIndex=open ? groups.flatMap(group=>group.rows).findIndex(c=>c.id===open) : -1;
  const displayed=pageSize ? Math.max(limit,selectedIndex+1) : total;
  let remaining = displayed;
  const visible = groups.flatMap(group => {
    if (remaining <= 0) return [];
    const rows = group.rows.slice(0, remaining);
    remaining -= rows.length;
    return [{ group, rows }];
  });
  return <div className="cl-cards">{visible.map(({ group, rows }) => <div key={group.key} className="cl-group">
    {group.label && <h3 className="cl-group-head">{group.label}<span className="count">{group.size}</span></h3>}
    <ul className="list cl-rows">{rows.map(c => <li key={c.id}>
      <Link className="lrow cl-row" prefetch={false} href={`/cabinet/clients/${c.id}`} aria-label={choiceLabel(c)} aria-current={open === c.id ? "true" : undefined}
        data-picked={picked.has(c.id) || undefined} onClick={event => onRow(event, c.id)}>
        {selecting && <span className="cl-check" aria-hidden="true">{picked.has(c.id) && <Icon name="check" />}</span>}
        <span className="cl-avatar"><Avatar name={c.name} photoId={c.avatarPhoto} thumbHash={c.avatarHash} /><i className="cl-dot" data-status={c.status} /></span>
        <span className="lrow-main">
          <span className="cl-row-title"><span className="lrow-title">{c.name}</span><Flags c={c} /></span>
          <span className="lrow-sub">{c.detail && c.detail + " · "}{secondLine(c, seg)}</span>
          {c.tags.length > 0 && <span className="cl-row-tags">{c.tags.slice(0, 3).map(tag => <span key={tag} className="cl-tag">{tag}</span>)}{c.tags.length > 3 && <span className="cl-tag">+{c.tags.length - 3}</span>}</span>}
        </span>
        <span className="lrow-end">
          <span className="cl-row-end">
            {c.status !== "regular" && <StatusPill status={c.status} />}
            <BalanceTag value={c.balance} />
          </span>
          <Icon name="chevron-right" className="lrow-chev" />
        </span>
      </Link>
    </li>)}</ul>
  </div>)}
    {pageSize && <MoreRows remaining={total - displayed} step={pageSize} automatic={pageSize !== 15}
      show={() => setLimit(displayed + pageSize)} />}
  </div>;
}

/* ---------- вид «Таблица» ---------- */
function nextOrder(state: State, current: Sort, by: Sort) {
  return { sort: by, desc: current === by && !state.desc };
}

function ColumnScroll(){
  const controls=useRef<HTMLSpanElement>(null);
  const [edges,setEdges]=useState({left:false,right:false});
  useEffect(()=>{
    const box=controls.current?.closest<HTMLElement>(".cl-table-wrap");
    const table=box?.querySelector("table");
    if(!box || !table)return;
    function sync(){
      if(!box)return;
      const left=box.scrollLeft>1;
      const right=box.scrollWidth-box.clientWidth-box.scrollLeft>1;
      setEdges(old=>old.left===left && old.right===right?old:{left,right});
    }
    const resize=new ResizeObserver(sync);
    resize.observe(box);resize.observe(table);
    box.addEventListener("scroll",sync,{passive:true});
    sync();
    return ()=>{box.removeEventListener("scroll",sync);resize.disconnect()};
  },[]);
  function move(sign:number){
    const box=controls.current?.closest<HTMLElement>(".cl-table-wrap");
    if(!box)return;
    const pinned=controls.current?.closest("th")?.offsetWidth??220;
    const step=Math.max(120,box.clientWidth-pinned-64);
    box.scrollBy({left:sign*step,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
  }
  return <span className="cl-column-scroll" ref={controls} hidden={!edges.left&&!edges.right}>
    <button type="button" disabled={!edges.left} onClick={()=>move(-1)} aria-label="Столбцы левее"><Icon name="chevron-left"/></button>
    <button type="button" disabled={!edges.right} onClick={()=>move(1)} aria-label="Столбцы правее"><Icon name="chevron-right"/></button>
  </span>;
}

function ClientTable({ widths, remote, ids, rows, state, sort, open, selecting, picked, onSort, onPick, onPickAll, onRow }: {
  widths: Partial<Record<Col,number>>; remote: boolean; ids: string[]; rows: { key: string; label: string; rows: ClientSummary[]; size: number }[]; state: State; sort: Sort; open: string | null;
  selecting: boolean; picked: Set<string>; onSort: (id: Sort) => void; onPick: (id: string) => void;
  onPickAll: (ids: string[]) => void; onRow: (event: MouseEvent, id: string) => void;
}) {
  const [localLimit, setLimit] = useState(100);
  const limit = remote ? Infinity : localLimit;
  let remaining = limit;
  const cols = [...new Set(state.cols)].map(id=>columns.find(col=>col.id===id)!);
  const all = ids;
  const allPicked = all.length > 0 && all.every(id => picked.has(id));
  const direction = (by: Sort) => {
    if (sort !== by) return undefined;
    const reversed = ["last", "visits", "revenue", "since"].includes(by);
    return state.desc !== reversed ? "descending" : "ascending";
  };
  // До подключения React сортировку выполняет обычный GET. После — тот же
  // порядок в памяти с обновлением адреса, без перехода и потери выделения.
  const sortButton = (by: Sort, label: string) => {
    const params = new URLSearchParams(writeState({ ...state, ...nextOrder(state, sort, by) }, open));
    return <form method="get" action="/cabinet/clients" className="cl-sort-form"
      onSubmit={event => { event.preventDefault(); onSort(by); }}>
      {Array.from(params, ([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <button type="submit">{label}{sort === by && <Icon name={direction(by) === "ascending" ? "sort-up" : "sort-down"} />}</button>
    </form>;
  };
  const cell = (c: ClientSummary, col: Col): ReactNode => {
    switch (col) {
      case "status": return <StatusPill status={c.status} />;
      case "phone": return c.phone ? <span className="cl-nowrap">{c.phone}</span> : <span className="cl-muted">—</span>;
      case "last": return c.last ? <span title={dateText(c.last)}>{dateShort(c.last)}<small>{agoText(c.daysSince)}</small></span> : <span className="cl-muted">—</span>;
      case "next": return c.nextDay ? <span title={c.nextService ?? undefined}>{dateShort(c.nextDay)}<small className="cl-cell-clip">{c.nextTime}{c.nextService ? ` · ${c.nextService}` : ""}</small></span> : <span className="cl-muted">—</span>;
      case "visits": return c.visits;
      case "revenue": return <span data-result={Number(c.revenue) < 0 ? "loss" : undefined}>{compactSum(Number(c.revenue))}</span>;
      case "check": return c.avgCheck ? compactAvg(c.avgCheck) : <span className="cl-muted">—</span>;
      case "balance": return Number(c.balance) ? <BalanceTag value={c.balance} /> : <span className="cl-muted">—</span>;
      case "interval": return c.interval ? <span>раз в {daysText(c.interval)}</span> : <span className="cl-muted">—</span>;
      // В таблице одна метка и «+N», полный список — во всплывающей подписке (находка T1-11: метки резались краем).
      case "tags": return c.tags.length ? <span className="cl-row-tags" title={c.tags.join(", ")}><span className="cl-tag">{c.tags[0]}</span>{c.tags.length > 1 && <span className="cl-tag">+{c.tags.length - 1}</span>}</span> : <span className="cl-muted">—</span>;
      case "source": return c.source || <span className="cl-muted">—</span>;
      case "birthday": return c.birthday ? <span>{dateShort("2000" + c.birthday.slice(4)).slice(0, 5)}{c.birthdayIn !== null && c.birthdayIn <= 14 && <small>{inText(c.birthdayIn)}</small>}</span> : <span className="cl-muted">—</span>;
    }
  };
  // На телефоне показываем те же выбранные столбцы, что и в широкой таблице.
  // Ключевые значения идут друг под другом, а не прячутся в горизонтальной прокрутке.
  let compactLimit = limit;
  return <>
    <div className="cl-table-fallback">
      {rows.map(group => {
        const groupRows = group.rows.slice(0, compactLimit);
        compactLimit -= groupRows.length;
        if (!groupRows.length) return null;
        return <div className="cl-group" key={group.key}>
          {group.label && <h3 className="cl-group-head">{group.label}<span className="count">{group.size}</span></h3>}
          <ul className="list cl-ledger">{groupRows.map(c => <li key={c.id} data-picked={picked.has(c.id) || undefined}>
            <Link prefetch={false} href={`/cabinet/clients/${c.id}`} onClick={event => onRow(event, c.id)}
              className="cl-ledger-row" aria-current={open === c.id ? "true" : undefined}>
              <span className="cl-ledger-top">
                {selecting && <span className="cl-check" aria-hidden="true">{picked.has(c.id) && <Icon name="check" />}</span>}
                <b>{choiceLabel(c)}</b>
                {state.cols.includes("status") && <StatusPill status={c.status} />}
                <Icon name="chevron-right" className="lrow-chev" />
              </span>
              <span className="cl-ledger-cells">
                {cols.filter(col => !["status", "balance", "tags"].includes(col.id)).map(col =>
                  <span key={col.id} data-column={col.id}>
                    <span className="cl-ledger-label">{col.label}</span>
                    <span className="cl-ledger-value">{cell(c, col.id)}</span>
                  </span>)}
              </span>
              <span className="cl-ledger-notes">
                {state.cols.includes("balance") && <BalanceTag value={c.balance} />}
                {state.cols.includes("tags") && c.tags.length > 0 && cell(c, "tags")}
              </span>
            </Link>
          </li>)}</ul>
        </div>;
      })}
      <MoreRows remaining={all.length-limit} show={() => setLimit(limit+100)} />
    </div>
    <div className="cl-table-wrap">
    <table className="cl-table">
      <thead><tr>
        {selecting && <th className="cl-td-check"><input type="checkbox" aria-label="Выбрать всех" checked={allPicked} onChange={() => onPickAll(all)} /></th>}
        <th className="cl-td-name" aria-label="Клиент" aria-sort={direction("name")}>
          {sortButton("name", "Клиент")}<ColumnScroll/>
        </th>
        {cols.map(col => {
          const by = "sort" in col ? col.sort : undefined;
          return <th key={col.id} style={{minWidth:widths[col.id]}} data-num={"num" in col || undefined} aria-sort={by && direction(by)}>
            {by ? sortButton(by, col.label) : col.label}
          </th>;
        })}
      </tr></thead>
      {rows.map(group => {
        const visible = group.rows.slice(0, remaining);
        remaining -= visible.length;
        if (!visible.length) return null;
        return <tbody key={group.key}>
        {group.label && <tr className="cl-tr-group"><th colSpan={cols.length + 1 + (selecting ? 1 : 0)} scope="rowgroup">{group.label}<span className="count">{group.size}</span></th></tr>}
        {visible.map(c => <tr key={c.id} aria-selected={open === c.id || undefined} data-picked={picked.has(c.id) || undefined}>
          {selecting && <td className="cl-td-check"><input type="checkbox" aria-label={`Выбрать: ${choiceLabel(c)}`} checked={picked.has(c.id)} onChange={() => onPick(c.id)} /></td>}
          <th scope="row" className="cl-td-name">
            <Link prefetch={false} href={`/cabinet/clients/${c.id}`} onClick={event => onRow(event, c.id)}>
              <span className="cl-avatar"><Avatar name={c.name} size="sm" photoId={c.avatarPhoto} thumbHash={c.avatarHash} /><i className="cl-dot" data-status={c.status} /></span>
              <span className="cl-name">{choiceLabel(c)}</span><Flags c={c} />
            </Link>
          </th>
          {cols.map(col => <td key={col.id} data-num={"num" in col || undefined}>{cell(c, col.id)}</td>)}
        </tr>)}
      </tbody>; })}
    </table>
    <MoreRows remaining={all.length-limit} show={() => setLimit(limit+100)} />
  </div></>;
}

/* ---------- вид «Доска» ---------- */
function ClientBoard({ clients, totals, load, busy }: {
  clients: ClientSummary[]; totals: Record<string,number>; load?: (status: ClientStatus) => void; busy: boolean;
}) {
  const [limits, setLimits] = useState<Partial<Record<ClientStatus,number>>>({});
  return <div className="cl-board">
    {statusOrder.map(status => {
      const rows = clients.filter(c => c.status === status);
      const count = totals[status] ?? 0;
      const visible = load ? rows.length : limits[status] ?? 100;
      return <section key={status} className="cl-lane" aria-label={`${statusLabels[status]}: ${count}`} data-status={status}>
        <header className="cl-lane-head">
          <span className="cl-lane-title"><i className="cl-dot" data-status={status} />{statusLabels[status]}<span className="count">{count}</span></span>
          <small>{statusHints[status]}</small>
        </header>
        {rows.length ? <ul className="cl-lane-list">{rows.slice(0,visible).map(c => <li key={c.id}>
          <Link className="cl-bcard" prefetch={false} href={`/cabinet/clients/${c.id}`}>
            <span className="cl-bcard-top"><Avatar name={c.name} size="sm" photoId={c.avatarPhoto} thumbHash={c.avatarHash} /><b>{choiceLabel(c)}</b><Flags c={c} /></span>
            <span className="cl-bcard-line">{status === "due" || status === "lost" ? rhythmText(c.interval, c.daysSince)
              : status === "course" && c.planName ? `${c.planName}: ${c.planDone} из ${c.planTotal}`
              : c.nextDay ? `Запись ${dateText(c.nextDay)}, ${c.nextTime}` : c.last ? `Был визит ${dateText(c.last)}` : "Визитов ещё не было"}</span>
            {status === "course" && c.planTotal ? <span className="cl-progress" aria-hidden="true"><i style={{ width: `${Math.round(100 * (c.planDone ?? 0) / c.planTotal)}%` }} /></span> : null}
            {(Number(c.balance) !== 0 || c.tags.length > 0) && <span className="cl-bcard-foot"><BalanceTag value={c.balance} />{c.tags.slice(0, 2).map(tag => <span key={tag} className="cl-tag">{tag}</span>)}</span>}
          </Link>
        </li>)}
          {!busy && count > visible && <li><MoreRows automatic={!load} step={load ? PAGE_SIZE : 100} remaining={count-visible} show={() => load ? load(status) : setLimits(prev => ({ ...prev, [status]: (prev[status] ?? 100)+100 }))} /></li>}
        </ul> : <p className="cl-lane-empty">Пока никого</p>}
      </section>;
    })}
  </div>;
}

/* ---------- вид «До и после» ---------- */
function ClientGallery({ clients: withPhotos, without, remote }: { clients: ClientSummary[]; without: number; remote: boolean }) {
  const [localLimit, setLimit] = useState(100);
  const limit = remote ? Infinity : localLimit;
  if (!withPhotos.length) return <Empty icon="camera" title="Пар фото «до и после» пока нет.">Пара появится, когда на приёме снимут фото до и после.</Empty>;
  return <div className="stack">
    <ul className="cl-gallery">{withPhotos.slice(0,limit).map(c => <li key={c.id}>
      <Link className="cl-gcard" prefetch={false} href={`/cabinet/clients/${c.id}#photos`}>
        <span className="cl-gpair">
          <span className="cl-gimg"><PhotoPreview id={c.photoBefore!} hash={c.photoBeforeHash} alt="" /><em>До</em></span>
          <span className="cl-gimg"><PhotoPreview id={c.photoAfter!} hash={c.photoAfterHash} alt="" /><em>После</em></span>
        </span>
        <span className="cl-gmeta"><b>{choiceLabel(c)}</b><small>{c.photoDay && dateText(c.photoDay)}{c.photoAngle ? ` · ${c.photoAngle}` : ""}{c.lastService ? ` · ${c.lastService}` : ""}</small></span>
      </Link>
    </li>)}</ul>
    <MoreRows remaining={withPhotos.length-limit} show={() => setLimit(limit+100)} />
    {without > 0 && <p className="cl-muted">Ещё у {clientsText(without)} нет пары фото «до и после».</p>}
  </div>;
}

/** Связь: звонок и мессенджеры ссылками (D-004: сами сообщения не отправляем). Удобный способ — первым и отмечен. */
export function ContactLinks({ phone, channel }: { phone: string; channel: string }) {
  const links = [
    { id: "phone", label: "Позвонить", href: telHref(phone), icon: "phone" as const },
    { id: "telegram", label: "Telegram", href: telegramHref(phone), icon: "send" as const },
    { id: "whatsapp", label: "WhatsApp", href: whatsappHref(phone), icon: "send" as const },
  ].sort((a, b) => Number(b.id === channel) - Number(a.id === channel));
  return <div className="cl-contact" role="group" aria-label="Связаться">
    {links.map(link => <a key={link.id} className="btn btn-sm btn-quiet" href={link.href} data-preferred={link.id === channel || undefined}
      {...(link.id === "phone" ? {} : { target: "_blank", rel: "noreferrer" })} title={link.id === channel ? "Клиенту так удобнее" : undefined}>
      <Icon name={link.icon} />{link.label}{link.id === channel && <span className="cl-pref"><span className="cl-sr">, клиенту так удобнее</span></span>}
    </a>)}
  </div>;
}

/* ---------- быстрый просмотр справа ---------- */
function ClientPeek({ c, onClose, paging }: { paging: ReactNode; c: ClientSummary; onClose?: () => void }) {
  const balance = Number(c.balance);
  return <div className="card cl-peek">
    {paging}
    <div className="cl-peek-head">
      <span className="cl-avatar"><Avatar name={c.name} size="lg" photoId={c.avatarPhoto} thumbHash={c.avatarHash} /><i className="cl-dot" data-status={c.status} /></span>
      <div className="cl-peek-title">
        <h2>{c.name}</h2>{c.detail?.includes("Карта") && <small>{c.detail}</small>}
        <p><StatusPill status={c.status} />{c.phone && <span className="cl-muted">{c.phone}</span>}</p>
      </div>
      {onClose && <button type="button" className="btn btn-sm btn-ghost cl-peek-close" onClick={onClose} aria-label="Закрыть просмотр"><Icon name="close" /></button>}
    </div>
    {c.contraindications && <p className="cl-warn"><Icon name="shield" /><span><b>Противопоказания.</b> {c.contraindications}</span></p>}
    <div className="cl-peek-actions">
      <Link className="btn btn-sm btn-primary" prefetch={false} href={`/cabinet/clients/${c.id}`}><Icon name="arrow-right" />Открыть карточку</Link>
      <Link prefetch={false} className="btn btn-sm btn-quiet" href={`/cabinet?client=${c.id}#quick-appointment`}><Icon name="plus" />Записать</Link>
    </div>
    {c.phone && <ContactLinks phone={c.phone} channel={c.channel} />}
    <dl className="cl-facts">
      <div><dt>Выручка всего</dt><dd>{Number(c.revenue) ? fullSum(Number(c.revenue)) : "—"}</dd></div>
      <div><dt>Визитов</dt><dd>{c.visits || "—"}</dd></div>
      <div><dt>Средний чек</dt><dd>{c.avgCheck ? fullSum(c.avgCheck) : "—"}</dd></div>
      <div><dt>Ритм</dt><dd>{c.interval ? `раз в ${daysText(c.interval)}` : "—"}</dd></div>
    </dl>
    <ul className="cl-peek-list">
      <li><Icon name="clock" /><span>{rhythmText(c.interval, c.daysSince)}</span></li>
      {c.nextDay && <li><Icon name="today" /><span>Запись {dateText(c.nextDay)}, {c.nextTime}{c.nextService ? ` · ${c.nextService}` : ""}</span></li>}
      {c.planName && <li><Icon name="course" /><span>{c.planName}: сделано {c.planDone} из {c.planTotal}</span></li>}
      {c.agreementNote && <li><Icon name="agreement" /><span>{c.agreementNote}{c.agreementFrom && <small> · {dateText(c.agreementFrom)}</small>}</span></li>}
      {balance !== 0 && <li><Icon name={balance < 0 ? "debt" : "advance"} /><span className={balance < 0 ? "cl-bad" : "cl-accent"}>{balance < 0 ? "Долг" : "Аванс"} {fullSum(Math.abs(balance))}</span></li>}
      {c.birthday && <li><Icon name="sparkle" /><span>День рождения {dateText("2000" + c.birthday.slice(4)).replace(/ 2000$/, "")}{c.birthdayIn !== null && c.birthdayIn <= 30 ? ` · ${inText(c.birthdayIn)}` : ""}</span></li>}
    </ul>
    {c.photoBefore && c.photoAfter && <div className="cl-gpair cl-peek-photos">
      <span className="cl-gimg"><PhotoPreview id={c.photoBefore} hash={c.photoBeforeHash} alt="Фото до" /><em>До</em></span>
      <span className="cl-gimg"><PhotoPreview id={c.photoAfter} hash={c.photoAfterHash} alt="Фото после" /><em>После</em></span>
    </div>}
    {c.pinned && <p className="cl-pinned"><Icon name="edit" />{c.pinned}</p>}
    {c.tags.length > 0 && <div className="cl-row-tags">{c.tags.map(tag => <span key={tag} className="cl-tag">{tag}</span>)}</div>}
  </div>;
}

