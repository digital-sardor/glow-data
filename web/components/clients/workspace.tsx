"use client";

import { choiceLabel } from "../../lib/client-choice";

import { PhotoPreview } from "../ui/photo-preview";
import { MoreRows } from "../ui/more-rows";

import "./clients.css";
import Link from "next/link";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { Avatar, Empty, FitMoney, Icon, Input, type IconName } from "../ui";
import { Sheet } from "../ui/pickers";
import { MutationForm } from "../ui/mutation-form";
import { toast } from "../ui/toast";
import { nameMatches } from "../../lib/translit";
import { dateShort, dateText } from "../../lib/dates";
import { statusHints, statusLabels, statusOrder, type ClientPulse, type ClientStatus, type ClientSummary } from "../../lib/clients";
import { agoText, clientsText, compactAvg, compactSum, daysText, fullSum, inText, phoneDigits, rhythmText, telegramHref, telHref, visitsText, whatsappHref } from "./format";
import { tagClients } from "../../app/cabinet/clients/actions";
import { useCan } from "../../features/tier/client";

/* ---------- модель вида ---------- */
const views = [
  { id: "list", label: "Карточки", icon: "menu" },
  { id: "table", label: "Таблица", icon: "table" },
  { id: "board", label: "Доска", icon: "columns" },
  { id: "gallery", label: "До и после", icon: "compare" },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
type View = (typeof views)[number]["id"];

const segments = [
  { id: "all", label: "Все" },
  { id: "due", label: "Пора написать" },
  { id: "debt", label: "Должники" },
  { id: "booked", label: "Записаны" },
  { id: "new", label: "Новые" },
  { id: "course", label: "На курсе" },
  { id: "regular", label: "Постоянные" },
  { id: "lost", label: "Давно не были" },
  { id: "advance", label: "С авансом" },
  { id: "birthday", label: "День рождения скоро" },
] as const;
type Segment = (typeof segments)[number]["id"];
const inSegment: Record<Segment, (c: ClientSummary) => boolean> = {
  all: () => true,
  // Сегмент «Новые» = плитка «Новые за 30 дней» (D-043): первый визит в последние 30 дней.
  new: c => c.first !== null && c.daysFirst !== null && c.daysFirst <= 29,
  course: c => c.status === "course",
  regular: c => c.status === "regular",
  due: c => c.status === "due",
  lost: c => c.status === "lost",
  debt: c => Number(c.balance) < 0,
  advance: c => Number(c.balance) > 0,
  birthday: c => c.birthdayIn !== null && c.birthdayIn <= 14,
  booked: c => c.nextDay !== null,
};
const segmentHints: Partial<Record<Segment, string>> = {
  new: "Первый визит — в последние 30 дней. Так же считают сводка выше и «Аналитика».",
  due: "Прошло больше обычного интервала между визитами и ещё неделя, а записи нет.",
  debt: "Здесь клиенты с неоплаченными услугами.",
  booked: "Есть запись впереди.",
  lost: "Не было больше 120 дней. Можно написать или оставить в покое.",
  birthday: "День рождения в ближайшие 14 дней.",
  advance: "Авансы за будущие процедуры.",
};
/** Порядок, который сегмент задаёт сам, пока косметолог не выбрал свой. */
const segmentSort: Partial<Record<Segment, Sort>> = { due: "since", lost: "since", debt: "balance", booked: "next", birthday: "birthday", advance: "balance" };

const sorts = [
  { id: "name", label: "По имени" },
  { id: "last", label: "Последний визит" },
  { id: "since", label: "Дольше всех не были" },
  { id: "next", label: "Ближайшая запись" },
  { id: "visits", label: "Больше визитов" },
  { id: "revenue", label: "Больше выручки" },
  { id: "balance", label: "Долг сначала" },
  { id: "birthday", label: "День рождения" },
] as const;
type Sort = (typeof sorts)[number]["id"];

const groups = [
  { id: "none", label: "Без групп" },
  { id: "status", label: "По статусу" },
  { id: "source", label: "По источнику" },
  { id: "tag", label: "По первой метке" },
  { id: "month", label: "По месяцу визита" },
  { id: "letter", label: "По букве" },
] as const;
type Group = (typeof groups)[number]["id"];

const columns = [
  { id: "status", label: "Статус" },
  { id: "phone", label: "Телефон" },
  { id: "last", label: "Последний визит", sort: "last" },
  { id: "next", label: "Запись", sort: "next" },
  { id: "visits", label: "Визитов", sort: "visits", num: true },
  { id: "revenue", label: "Выручка", sort: "revenue", num: true },
  { id: "check", label: "Средний чек", num: true },
  { id: "balance", label: "Расчёты", sort: "balance", num: true },
  { id: "interval", label: "Ритм" },
  { id: "tags", label: "Метки" },
  { id: "source", label: "Источник" },
  { id: "birthday", label: "День рождения", sort: "birthday" },
] as const satisfies readonly { id: string; label: string; sort?: Sort; num?: boolean }[];
type Col = (typeof columns)[number]["id"];
const defaultCols: Col[] = ["status", "last", "next", "visits", "revenue", "balance", "tags"];

const lastRanges = [
  { id: "", label: "Любой" },
  { id: "30", label: "До 30 дней" },
  { id: "90", label: "31–90 дней" },
  { id: "180", label: "91–180 дней" },
  { id: "old", label: "Больше 180 дней" },
  { id: "never", label: "Не было" },
] as const;
const moneyRanges = [
  { id: "", label: "Любые" }, { id: "debt", label: "Есть долг" }, { id: "advance", label: "Есть аванс" }, { id: "zero", label: "В расчёте" },
] as const;
const flagList = [
  { id: "contra", label: "Есть противопоказания" },
  { id: "agreement", label: "Есть договорённость" },
  { id: "photos", label: "Есть фото до и после" },
  { id: "notes", label: "Есть закреплённая заметка" },
] as const;
type Flag = (typeof flagList)[number]["id"];

type Filters = { source: string[]; tag: string[]; service: string[]; last: string; money: string; flags: Flag[] };
type State = { view: View; seg: Segment; q: string; sort: Sort | ""; desc: boolean; group: Group; f: Filters; cols: Col[]; dense: boolean };
const emptyFilters: Filters = { source: [], tag: [], service: [], last: "", money: "", flags: [] };
const PREFS = "glow.clients.view";

const list = (value: string | undefined) => value ? value.split(",").filter(Boolean) : [];
const pick = <T extends string>(value: string | undefined, allowed: readonly { id: T }[], fallback: T) =>
  allowed.some(item => item.id === value) ? value as T : fallback;

function readState(params: Record<string, string | undefined>): State {
  return {
    view: pick(params.view, views, "list"),
    seg: pick(params.seg, segments, "all"),
    q: params.q ?? "",
    sort: params.sort ? pick(params.sort, sorts, "name") : "",
    desc: params.dir === "desc",
    group: pick(params.group, groups, "none"),
    f: {
      source: list(params.src), tag: list(params.tag), service: list(params.svc),
      last: pick(params.last, lastRanges, ""), money: pick(params.money, moneyRanges, ""),
      flags: list(params.flag).filter((flag): flag is Flag => flagList.some(item => item.id === flag)),
    },
    cols: params.cols !== undefined ? list(params.cols).filter((col): col is Col => columns.some(item => item.id === col)) : defaultCols,
    dense: params.dense === "1",
  };
}

function writeState(state: State, open: string | null) {
  const params = new URLSearchParams();
  if (state.view !== "list") params.set("view", state.view);
  if (state.seg !== "all") params.set("seg", state.seg);
  if (state.q) params.set("q", state.q);
  if (state.sort) params.set("sort", state.sort);
  if (state.desc) params.set("dir", "desc");
  if (state.group !== "none") params.set("group", state.group);
  if (state.f.source.length) params.set("src", state.f.source.join(","));
  if (state.f.tag.length) params.set("tag", state.f.tag.join(","));
  if (state.f.service.length) params.set("svc", state.f.service.join(","));
  if (state.f.last) params.set("last", state.f.last);
  if (state.f.money) params.set("money", state.f.money);
  if (state.f.flags.length) params.set("flag", state.f.flags.join(","));
  if (state.cols.join() !== defaultCols.join()) params.set("cols", state.cols.join(","));
  if (state.dense) params.set("dense", "1");
  if (open) params.set("open", open);
  return params.toString();
}

const filterCount = (f: Filters) => f.source.length + f.tag.length + f.service.length + (f.last ? 1 : 0) + (f.money ? 1 : 0) + f.flags.length;

function sameFilters(a: Filters, b: Filters) {
  const same = (x: string[], y: string[]) => x.length === y.length && x.every(v => y.includes(v));
  return a.last === b.last && a.money === b.money && same(a.flags, b.flags)
    && same(a.source, b.source) && same(a.tag, b.tag) && same(a.service, b.service);
}

function passes(c: ClientSummary, f: Filters) {
  if (f.source.length && !f.source.includes(c.source || "Не указан")) return false;
  if (f.tag.length && !f.tag.some(tag => c.tags.includes(tag))) return false;
  if (f.service.length && !f.service.some(service => c.services.includes(service))) return false;
  const since = c.daysSince;
  if (f.last === "never" && since !== null) return false;
  if (f.last && f.last !== "never") {
    if (since === null) return false;
    if (f.last === "30" && since > 30) return false;
    if (f.last === "90" && (since <= 30 || since > 90)) return false;
    if (f.last === "180" && (since <= 90 || since > 180)) return false;
    if (f.last === "old" && since <= 180) return false;
  }
  const balance = Number(c.balance);
  if (f.money === "debt" && balance >= 0) return false;
  if (f.money === "advance" && balance <= 0) return false;
  if (f.money === "zero" && balance !== 0) return false;
  for (const flag of f.flags) {
    if (flag === "contra" && !c.contraindications) return false;
    if (flag === "agreement" && !c.agreementsOpen) return false;
    if (flag === "photos" && !(c.photoBefore && c.photoAfter)) return false;
    if (flag === "notes" && !c.pinned) return false;
  }
  return true;
}

function searches(c: ClientSummary, query: string) {
  if (!query) return true;
  const digits = query.replace(/\D/g, "");
  if (digits.length >= 3 && phoneDigits(c.phone).includes(digits)) return true;
  if (nameMatches(c.name, query)) return true;
  const lower = query.toLowerCase();
  return c.tags.some(tag => tag.toLowerCase().includes(lower));
}

const far = 1e9;
function compare(sort: Sort, a: ClientSummary, b: ClientSummary) {
  switch (sort) {
    case "last": return (b.last ?? "").localeCompare(a.last ?? "");
    case "since": return (b.daysSince ?? -1) - (a.daysSince ?? -1);
    case "next": return (a.nextDay ?? "9999").localeCompare(b.nextDay ?? "9999") || (a.nextTime ?? "").localeCompare(b.nextTime ?? "");
    case "visits": return b.visits - a.visits;
    case "revenue": return Number(b.revenue) - Number(a.revenue);
    case "balance": {
      const x = Number(a.balance), y = Number(b.balance);
      if ((x < 0) !== (y < 0)) return x < 0 ? -1 : 1;
      return x < 0 ? x - y : y - x;
    }
    case "birthday": return (a.birthdayIn ?? far) - (b.birthdayIn ?? far);
    default: return a.name.localeCompare(b.name, "ru");
  }
}

const monthNames = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
function groupOf(group: Group, c: ClientSummary): [string, string] {
  switch (group) {
    case "status": return [String(statusOrder.indexOf(c.status)), statusLabels[c.status]];
    case "source": return [c.source || "яя", c.source || "Источник не указан"];
    case "tag": return [c.tags[0] ?? "яя", c.tags[0] ?? "Без меток"];
    case "month": return c.last ? [`~${9999 - Number(c.last.slice(0, 4))}-${99 - Number(c.last.slice(5, 7))}`, `${monthNames[Number(c.last.slice(5, 7)) - 1]} ${c.last.slice(0, 4)}`] : ["~~", "Визитов не было"];
    case "letter": { const letter = c.name.trim()[0]?.toUpperCase() ?? "#"; return [letter, letter]; }
    default: return ["", ""];
  }
}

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
export function ClientsWorkspace({ clients, pulse, today, tags, initial }: {
  clients: ClientSummary[]; pulse: ClientPulse; today: string; tags: string[];
  initial: Record<string, string | undefined>;
}) {
  const [state, setState] = useState<State>(() => readState(initial));
  const [open, setOpen] = useState<string | null>(initial.open ?? null);
  const [sheet, setSheet] = useState<"" | "filters" | "display" | "tag">("");
  // У листов есть явная кнопка подтверждения. Любой другой способ закрытия отменяет черновик.
  const [draft, setDraft] = useState(state);
  function beginSheet(kind: "filters" | "display") {
    setDraft(state);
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

  const options = useMemo(() => ({
    sources: [...new Set(clients.map(c => c.source || "Не указан"))].sort((a, b) => a.localeCompare(b, "ru")),
    services: [...new Set(clients.flatMap(c => c.services))].sort((a, b) => a.localeCompare(b, "ru")),
  }), [clients]);

  const filtered = useMemo(() => clients.filter(c => passes(c, state.f) && searches(c, query)), [clients, state.f, query]);
  const counts = useMemo(() => Object.fromEntries(segments.map(s => [s.id, filtered.filter(inSegment[s.id]).length])) as Record<Segment, number>, [filtered]);
  const shownSegs = segments.filter(s => s.id === "all" || counts[s.id] > 0 || state.seg === s.id);
  // Выбранный сегмент не скрывается, в счётчик «Ещё» входят только остальные.
  const hiddenCount = (limit: number) => shownSegs.slice(limit).filter(item => item.id !== state.seg).length;
  const sort: Sort = state.sort || segmentSort[state.seg] || "name";
  const shown = useMemo(() => {
    const rows = filtered.filter(inSegment[state.seg]).sort((a, b) => compare(sort, a, b) || a.name.localeCompare(b.name, "ru"));
    return state.desc ? rows.reverse() : rows;
  }, [filtered, state.seg, sort, state.desc]);
  const grouped = useMemo(() => {
    if (state.group === "none") return [{ key: "", label: "", rows: shown }];
    const map = new Map<string, { key: string; label: string; rows: ClientSummary[] }>();
    for (const c of shown) {
      const [key, label] = groupOf(state.group, c);
      if (!map.has(key)) map.set(key, { key, label, rows: [] });
      map.get(key)!.rows.push(c);
    }
    return [...map.values()].sort((a, b) => a.key.localeCompare(b.key, "ru"));
  }, [shown, state.group]);

  // Базовая версия: «Таблица» и «Доска» — Pro (реестр функций). Сохранённый вид не теряется, просто показываем «Карточки».
  const canViews = useCan("clientViews");
  const view: View = !canViews && (state.view === "table" || state.view === "board") ? "list" : state.view;
  const shownViews = canViews ? views : views.filter(item => item.id !== "table" && item.id !== "board");
  // На ноутбуке: у карточек — колонка справа, у таблицы — выезжающая панель поверх, чтобы колонкам хватало места.
  const peekMode = !wide ? null : view === "list" ? "side" : view === "table" ? "drawer" : null;
  // Список слева — карточка справа (книга v8, гл. 40): у карточек колонка справа не пустует, сразу открыт первый клиент.
  const shownId = (open && shown.some(c => c.id === open) ? open : null) ?? (peekMode === "side" ? shown[0]?.id ?? null : null);
  const openClient = shownId ? clients.find(c => c.id === shownId) ?? null : null;
  const peekable = peekMode !== null;
  const nFilters = filterCount(state.f);
  const due = counts.due;
  const previewCount = sheet === "filters"
    ? clients.filter(c => inSegment[state.seg](c) && passes(c, draft.f) && searches(c, state.q.trim())).length : 0;
  function applyFilters() {
    if (!sameFilters(state.f, draft.f)) patch({ f: draft.f });
    setSheet("");
  }
  function applyDisplay() {
    const { sort, desc, group, dense, cols } = draft;
    patch({ sort, desc, group, dense, cols });
    setSheet("");
  }
  const balanceMode = state.f.money || state.seg;
  const showBalance = shown.length > 0 && (balanceMode === "debt" || balanceMode === "advance");

  function rowClick(event: MouseEvent, id: string) {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
    if (selecting) { event.preventDefault(); toggle(id); return; }
    // На ноутбуке первое нажатие показывает клиента справа, второе — открывает карточку.
    if (peekable && shownId !== id) { event.preventDefault(); setOpen(id); }
  }
  function toggle(id: string) {
    setPicked(current => { const next = new Set(current); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  }
  function copyPhones() {
    const lines = clients.filter(c => picked.has(c.id) && c.phone).map(c => `${c.name}\t${c.phone}`);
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
  if (clients.length === 0) return <div className="cl-root">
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
          {s.label} <span className="count">{counts[s.id]}</span>
        </button>)}
        {[4, 6].map(limit => hiddenCount(limit) > 0 && <button key={limit} type="button" className="chip cl-seg-more"
          data-limit={limit} aria-expanded={moreSegs} onClick={() => setMoreSegs(!moreSegs)}>
          {moreSegs ? "Свернуть" : `Ещё ${hiddenCount(limit)}`}<Icon name={moreSegs ? "chevron-up" : "chevron-down"} />
        </button>)}
      </div>
    </div>



    {(nFilters > 0 || segmentHints[state.seg] || query) && <div className="cl-context">
      {showBalance
        ? <p className="cl-hint cl-balance-summary" role="status">
            <span>{balanceMode === "debt" ? "Долг" : "Аванс"} по списку</span>
            <b>{fullSum(Math.abs(shown.reduce((sum, c) => sum + Number(c.balance), 0)))}</b>
          </p>
        : segmentHints[state.seg] && <p className="cl-hint"><Icon name="info" />{segmentHints[state.seg]}</p>}
      {(nFilters > 0 || query) && <div className="cl-active">
        <span>{clientsText(shown.length)}</span>
        {query && <button type="button" className="cl-pill" aria-label="Очистить поиск" onClick={() => patch({ q: "" })}><span>«{query}»</span><Icon name="close" /></button>}
        {state.f.source.map(v => <button key={"s" + v} type="button" className="cl-pill" onClick={() => patchFilters({ source: state.f.source.filter(x => x !== v) })}>{v}<Icon name="close" /></button>)}
        {state.f.tag.map(v => <button key={"t" + v} type="button" className="cl-pill" onClick={() => patchFilters({ tag: state.f.tag.filter(x => x !== v) })}><Icon name="tag" />{v}<Icon name="close" /></button>)}
        {state.f.service.map(v => <button key={"v" + v} type="button" className="cl-pill" onClick={() => patchFilters({ service: state.f.service.filter(x => x !== v) })}>{v}<Icon name="close" /></button>)}
        {state.f.last && <button type="button" className="cl-pill" onClick={() => patchFilters({ last: "" })}>Визит: {lastRanges.find(r => r.id === state.f.last)?.label.toLowerCase()}<Icon name="close" /></button>}
        {state.f.money && <button type="button" className="cl-pill" onClick={() => patchFilters({ money: "" })}>{moneyRanges.find(r => r.id === state.f.money)?.label}<Icon name="close" /></button>}
        {state.f.flags.map(v => <button key={v} type="button" className="cl-pill" onClick={() => patchFilters({ flags: state.f.flags.filter(x => x !== v) })}>{flagList.find(x => x.id === v)?.label}<Icon name="close" /></button>)}
        {shown.length > 0 && <button type="button" className="cl-reset" onClick={reset}>Сбросить всё</button>}
      </div>}
    </div>}

    <div className="cl-body" data-peek={(peekMode === "side" && openClient) || undefined}>
      <section className="cl-main" aria-label="Все клиенты" data-view={view}>
        {shown.length === 0 ? <Empty icon="search" title={clients.length ? "Никого не нашли." : "Пока никого."}
          action={clients.length ? <button type="button" className="btn btn-sm" onClick={reset}>Сбросить отбор</button> : undefined}>
          {clients.length ? "Проверьте написание или ослабьте фильтры." : "Запишите клиента на «Сегодня» — карточка создастся сама. Или нажмите «Новый клиент» вверху."}
        </Empty>
          : view === "table" ? <>
            <ClientTable rows={grouped} state={state} sort={sort} open={open} selecting={selecting} picked={picked}
              onSort={id => patch(nextOrder(state, sort, id))}
              onPick={toggle} onPickAll={ids => setPicked(current => ids.every(id => current.has(id)) ? new Set() : new Set(ids))}
              onRow={rowClick} />
          </>
          : view === "board" ? <ClientBoard clients={shown} />
          : view === "gallery" ? <ClientGallery clients={shown} />
          : <ClientCards pageSize={wide ? 15 : shown.length > 100 ? 50 : undefined} groups={grouped} seg={state.seg} open={shownId} selecting={selecting} picked={picked} onRow={rowClick} />}
      </section>
      {peekMode === "side" && openClient && <aside className="cl-aside" aria-label={`Клиент: ${openClient.name}`}>
        <ClientPeek c={openClient} />
      </aside>}
    </div>
    {peekMode === "drawer" && openClient && <aside className="cl-drawer" aria-label={`Клиент: ${openClient.name}`}>
      <ClientPeek c={openClient} onClose={() => setOpen(null)} />
    </aside>}

    {selecting && <div className="cl-bulk" role="region" aria-label="Действия с выбранными">
      <span className="cl-bulk-count" role="status"><span>Выбрано </span><b>{picked.size}</b> из {shown.length}</span>
      <button type="button" className="btn btn-sm btn-quiet" disabled={!shown.length}
        onClick={() => setPicked(picked.size === shown.length ? new Set() : new Set(shown.map(c => c.id)))}>
        {picked.size && picked.size === shown.length ? "Снять" : "Все"}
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
          <button type="button" className="btn btn-primary" onClick={applyFilters}>Показать {clientsText(previewCount)}</button>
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
            set={next => editDraft({ cols: columns.map(c => c.id).filter(id => (next as string[]).includes(id)) })} />)}
        </FilterGroup>
        <div className="cl-sheet-foot">
          <button type="button" className="btn" onClick={() => editDraft({ sort: "", desc: false, group: "none", dense: false, cols: defaultCols })}>Как было</button>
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
      {ids.map(id => <input key={id} type="hidden" name="ids" value={id} />)}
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
  pageSize?: number; groups: { key: string; label: string; rows: ClientSummary[] }[]; seg: Segment; open: string | null;
  selecting: boolean; picked: Set<string>; onRow: (event: MouseEvent, id: string) => void;
}) {
  const [limit, setLimit] = useState(15);
  useEffect(() => { setLimit(pageSize ?? 15); }, [groups, pageSize]);
  const total = groups.reduce((n, group) => n + group.rows.length, 0);
  let remaining = pageSize ? limit : total;
  const visible = groups.flatMap(group => {
    if (remaining <= 0) return [];
    const rows = group.rows.slice(0, remaining);
    remaining -= rows.length;
    return [{ group, rows }];
  });
  return <div className="cl-cards">{visible.map(({ group, rows }) => <div key={group.key} className="cl-group">
    {group.label && <h3 className="cl-group-head">{group.label}<span className="count">{group.rows.length}</span></h3>}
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
    {pageSize && <MoreRows remaining={total - limit} step={pageSize} automatic={pageSize !== 15}
      show={() => setLimit(limit + pageSize)} />}
  </div>;
}

/* ---------- вид «Таблица» ---------- */
function nextOrder(state: State, current: Sort, by: Sort) {
  return { sort: by, desc: current === by && !state.desc };
}

function ClientTable({ rows, state, sort, open, selecting, picked, onSort, onPick, onPickAll, onRow }: {
  rows: { key: string; label: string; rows: ClientSummary[] }[]; state: State; sort: Sort; open: string | null;
  selecting: boolean; picked: Set<string>; onSort: (id: Sort) => void; onPick: (id: string) => void;
  onPickAll: (ids: string[]) => void; onRow: (event: MouseEvent, id: string) => void;
}) {
  const [limit, setLimit] = useState(100);
  let remaining = limit;
  const cols = columns.filter(col => state.cols.includes(col.id));
  const all = rows.flatMap(group => group.rows.map(c => c.id));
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
          {group.label && <h3 className="cl-group-head">{group.label}<span className="count">{group.rows.length}</span></h3>}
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
        <th className="cl-td-name" aria-sort={direction("name")}>
          {sortButton("name", "Клиент")}
        </th>
        {cols.map(col => {
          const by = "sort" in col ? col.sort : undefined;
          return <th key={col.id} data-num={"num" in col || undefined} aria-sort={by && direction(by)}>
            {by ? sortButton(by, col.label) : col.label}
          </th>;
        })}
      </tr></thead>
      {rows.map(group => {
        const visible = group.rows.slice(0, remaining);
        remaining -= visible.length;
        if (!visible.length) return null;
        return <tbody key={group.key}>
        {group.label && <tr className="cl-tr-group"><th colSpan={cols.length + 1 + (selecting ? 1 : 0)} scope="rowgroup">{group.label}<span className="count">{group.rows.length}</span></th></tr>}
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
function ClientBoard({ clients }: { clients: ClientSummary[] }) {
  const [limits, setLimits] = useState<Partial<Record<ClientStatus,number>>>({});
  return <div className="cl-board">
    {statusOrder.map(status => {
      const rows = clients.filter(c => c.status === status);
      return <section key={status} className="cl-lane" aria-label={`${statusLabels[status]}: ${rows.length}`} data-status={status}>
        <header className="cl-lane-head">
          <span className="cl-lane-title"><i className="cl-dot" data-status={status} />{statusLabels[status]}<span className="count">{rows.length}</span></span>
          <small>{statusHints[status]}</small>
        </header>
        {rows.length ? <ul className="cl-lane-list">{rows.slice(0,limits[status] ?? 100).map(c => <li key={c.id}>
          <Link className="cl-bcard" prefetch={false} href={`/cabinet/clients/${c.id}`}>
            <span className="cl-bcard-top"><Avatar name={c.name} size="sm" photoId={c.avatarPhoto} thumbHash={c.avatarHash} /><b>{choiceLabel(c)}</b><Flags c={c} /></span>
            <span className="cl-bcard-line">{status === "due" || status === "lost" ? rhythmText(c.interval, c.daysSince)
              : status === "course" && c.planName ? `${c.planName}: ${c.planDone} из ${c.planTotal}`
              : c.nextDay ? `Запись ${dateText(c.nextDay)}, ${c.nextTime}` : c.last ? `Был визит ${dateText(c.last)}` : "Визитов ещё не было"}</span>
            {status === "course" && c.planTotal ? <span className="cl-progress" aria-hidden="true"><i style={{ width: `${Math.round(100 * (c.planDone ?? 0) / c.planTotal)}%` }} /></span> : null}
            {(Number(c.balance) !== 0 || c.tags.length > 0) && <span className="cl-bcard-foot"><BalanceTag value={c.balance} />{c.tags.slice(0, 2).map(tag => <span key={tag} className="cl-tag">{tag}</span>)}</span>}
          </Link>
        </li>)}
          {rows.length > (limits[status] ?? 100) && <li><MoreRows remaining={rows.length-(limits[status] ?? 100)} show={() => setLimits(prev => ({ ...prev, [status]: (prev[status] ?? 100)+100 }))} /></li>}
        </ul> : <p className="cl-lane-empty">Пока никого</p>}
      </section>;
    })}
  </div>;
}

/* ---------- вид «До и после» ---------- */
function ClientGallery({ clients }: { clients: ClientSummary[] }) {
  const [limit, setLimit] = useState(100);
  const withPhotos = clients.filter(c => c.photoBefore && c.photoAfter).sort((a, b) => (b.photoDay ?? "").localeCompare(a.photoDay ?? ""));
  const without = clients.length - withPhotos.length;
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
function ClientPeek({ c, onClose }: { c: ClientSummary; onClose?: () => void }) {
  const balance = Number(c.balance);
  return <div className="card cl-peek" key={c.id}>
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

