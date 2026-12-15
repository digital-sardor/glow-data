import type { IconName } from "../ui";
import { statusLabels, statusOrder } from "../../lib/clients";
import type { ListClient as ClientSummary } from "../../lib/client-list";
import { searchKey } from "../../lib/translit";
import { phoneDigits } from "./format";

/* ---------- модель вида ---------- */
export const views = [
  { id: "list", label: "Карточки", icon: "menu" },
  { id: "table", label: "Таблица", icon: "table" },
  { id: "board", label: "Доска", icon: "columns" },
  { id: "gallery", label: "До и после", icon: "compare" },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
export type View = (typeof views)[number]["id"];

export const segments = [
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
export type Segment = (typeof segments)[number]["id"];
export const inSegment: Record<Segment, (c: ClientSummary) => boolean> = {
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
export const segmentHints: Partial<Record<Segment, string>> = {
  new: "Первый визит — в последние 30 дней. Так же считают сводка выше и «Аналитика».",
  due: "Прошло больше обычного интервала между визитами и ещё неделя, а записи нет.",
  debt: "Здесь клиенты с неоплаченными услугами.",
  booked: "Есть запись впереди.",
  lost: "Не было больше 120 дней. Можно написать или оставить в покое.",
  birthday: "День рождения в ближайшие 14 дней.",
  advance: "Авансы за будущие процедуры.",
};
/** Порядок, который сегмент задаёт сам, пока косметолог не выбрал свой. */
export const segmentSort: Partial<Record<Segment, Sort>> = { due: "since", lost: "since", debt: "balance", booked: "next", birthday: "birthday", advance: "balance" };

export const sorts = [
  { id: "name", label: "По имени" },
  { id: "last", label: "Последний визит" },
  { id: "since", label: "Дольше всех не были" },
  { id: "next", label: "Ближайшая запись" },
  { id: "visits", label: "Больше визитов" },
  { id: "revenue", label: "Больше выручки" },
  { id: "balance", label: "Долг сначала" },
  { id: "birthday", label: "День рождения" },
] as const;
export type Sort = (typeof sorts)[number]["id"];

export const groups = [
  { id: "none", label: "Без групп" },
  { id: "status", label: "По статусу" },
  { id: "source", label: "По источнику" },
  { id: "tag", label: "По первой метке" },
  { id: "month", label: "По месяцу визита" },
  { id: "letter", label: "По букве" },
] as const;
export type Group = (typeof groups)[number]["id"];

export const columns = [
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
export type Col = (typeof columns)[number]["id"];
export const defaultCols: Col[] = ["status", "last", "next", "visits", "revenue", "balance", "tags"];

export const lastRanges = [
  { id: "", label: "Любой" },
  { id: "30", label: "До 30 дней" },
  { id: "90", label: "31–90 дней" },
  { id: "180", label: "91–180 дней" },
  { id: "old", label: "Больше 180 дней" },
  { id: "never", label: "Не было" },
] as const;
export const moneyRanges = [
  { id: "", label: "Любые" }, { id: "debt", label: "Есть долг" }, { id: "advance", label: "Есть аванс" }, { id: "zero", label: "В расчёте" },
] as const;
export const flagList = [
  { id: "contra", label: "Есть противопоказания" },
  { id: "agreement", label: "Есть договорённость" },
  { id: "photos", label: "Есть фото до и после" },
  { id: "notes", label: "Есть закреплённая заметка" },
] as const;
export type Flag = (typeof flagList)[number]["id"];

export type Filters = { source: string[]; tag: string[]; service: string[]; last: string; money: string; flags: Flag[] };
export type State = { view: View; seg: Segment; q: string; sort: Sort | ""; desc: boolean; group: Group; f: Filters; cols: Col[]; dense: boolean };
export const emptyFilters: Filters = { source: [], tag: [], service: [], last: "", money: "", flags: [] };
export const PREFS = "glow.clients.view";

const list = (value: string | undefined) => value ? value.split(",").filter(Boolean) : [];
export const pick = <T extends string>(value: string | undefined, allowed: readonly { id: T }[], fallback: T) =>
  allowed.some(item => item.id === value) ? value as T : fallback;

// Запятая внутри названия услуги или источника не разделяет варианты фильтра.
const readValues = (value?: string) => list(value).map(item => item.replaceAll("%2C",",").replaceAll("%25","%"));
const writeValues = (values: string[]) => values.map(item => item.replaceAll("%","%25").replaceAll(",","%2C")).join(",");

export function readState(params: Record<string, string | undefined>): State {
  return {
    view: pick(params.view, views, "list"),
    seg: pick(params.seg, segments, "all"),
    q: params.q ?? "",
    sort: params.sort ? pick(params.sort, sorts, "name") : "",
    desc: params.dir === "desc",
    group: pick(params.group, groups, "none"),
    f: {
      source: readValues(params.src), tag: list(params.tag), service: readValues(params.svc),
      last: pick(params.last, lastRanges, ""), money: pick(params.money, moneyRanges, ""),
      flags: list(params.flag).filter((flag): flag is Flag => flagList.some(item => item.id === flag)),
    },
    cols: params.cols !== undefined ? [...new Set(list(params.cols).filter((col): col is Col => columns.some(item => item.id === col)))] : defaultCols,
    dense: params.dense === "1",
  };
}

export function writeState(state: State, open: string | null) {
  const params = new URLSearchParams();
  if (state.view !== "list") params.set("view", state.view);
  if (state.seg !== "all") params.set("seg", state.seg);
  if (state.q) params.set("q", state.q);
  if (state.sort) params.set("sort", state.sort);
  if (state.desc) params.set("dir", "desc");
  if (state.group !== "none") params.set("group", state.group);
  if (state.f.source.length) params.set("src", writeValues(state.f.source));
  if (state.f.tag.length) params.set("tag", state.f.tag.join(","));
  if (state.f.service.length) params.set("svc", writeValues(state.f.service));
  if (state.f.last) params.set("last", state.f.last);
  if (state.f.money) params.set("money", state.f.money);
  if (state.f.flags.length) params.set("flag", state.f.flags.join(","));
  if (state.cols.join() !== defaultCols.join()) params.set("cols", state.cols.join(","));
  if (state.dense) params.set("dense", "1");
  if (open) params.set("open", open);
  return params.toString();
}

export const filterCount = (f: Filters) => f.source.length + f.tag.length + f.service.length + (f.last ? 1 : 0) + (f.money ? 1 : 0) + f.flags.length;

export function sameFilters(a: Filters, b: Filters) {
  const same = (x: string[], y: string[]) => x.length === y.length && x.every(v => y.includes(v));
  return a.last === b.last && a.money === b.money && same(a.flags, b.flags)
    && same(a.source, b.source) && same(a.tag, b.tag) && same(a.service, b.service);
}

export function passes(c: ClientSummary, f: Filters) {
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

// Ключи строятся лениво, живут не дольше объекта клиента и переиспользуются при вводе.
const searchIndex = new WeakMap<Pick<ClientSummary,"name"|"tags"|"phone">, { name: string; latin: string; phone: string; tags: string[] }>();
export function matcher(query: string) {
  const lower = query.trim().toLowerCase();
  const digits = lower.replace(/\D/g, "");
  const latin = searchKey(lower);
  return (c: Pick<ClientSummary,"name"|"tags"|"phone">) => {
    if (!lower) return true;
    let entry = searchIndex.get(c);
    if (!entry) {
      entry = { name: c.name.toLowerCase(), latin: searchKey(c.name), phone: phoneDigits(c.phone), tags: c.tags.map(tag => tag.toLowerCase()) };
      searchIndex.set(c, entry);
    }
    return (digits.length >= 3 && entry.phone.includes(digits)) || entry.name.includes(lower)
      || (!!latin && entry.latin.includes(latin)) || entry.tags.some(tag => tag.includes(lower));
  };
}

const far = 1e9;
export function compare(sort: Sort, a: ClientSummary, b: ClientSummary) {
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
export function groupOf(group: Group, c: ClientSummary): [string, string] {
  switch (group) {
    case "status": return [String(statusOrder.indexOf(c.status)), statusLabels[c.status]];
    case "source": return [c.source || "яя", c.source || "Источник не указан"];
    case "tag": return [c.tags[0] ?? "яя", c.tags[0] ?? "Без меток"];
    case "month": return c.last ? [`~${9999 - Number(c.last.slice(0, 4))}-${99 - Number(c.last.slice(5, 7))}`, `${monthNames[Number(c.last.slice(5, 7)) - 1]} ${c.last.slice(0, 4)}`] : ["~~", "Визитов не было"];
    case "letter": { const letter = c.name.trim()[0]?.toUpperCase() ?? "#"; return [letter, letter]; }
    default: return ["", ""];
  }
}


export const PAGE_SIZE = 50;
export const LOCAL_LIMIT = 150;

export function directoryKey(state: State) {
  return writeState({ ...state, q: state.q.trim(), dense: false, cols: defaultCols }, null);
}

export function optionsFor(clients: ClientSummary[]) {
  const order = (a: string, b: string) => a.localeCompare(b, "ru");
  return {
    sources: [...new Set(clients.map(c => c.source || "Не указан"))].sort(order),
    services: [...new Set(clients.flatMap(c => c.services))].sort(order),
  };
}

export function countMatches(clients: ClientSummary[], state: State) {
  const matches = matcher(state.q);
  return clients.reduce((n,c) => n + Number(inSegment[state.seg](c) && passes(c,state.f) && matches(c)),0);
}

// Общий порядок для локального списка, первого ответа и следующих страниц.
// При одинаковых именах порядок не должен зависеть от плана запроса PostgreSQL.
export function directoryResult(clients: ClientSummary[], state: State) {
  const matches = matcher(state.q);
  const filtered = clients.filter(c => passes(c,state.f) && matches(c));
  const counts = Object.fromEntries(segments.map(s => [s.id,filtered.reduce((n,c) => n + Number(inSegment[s.id](c)),0)])) as Record<Segment,number>;
  const sort = state.sort || segmentSort[state.seg] || "name";
  const shown = filtered.filter(inSegment[state.seg]).sort((a,b) =>
    compare(sort,a,b) || a.name.localeCompare(b.name,"ru") || a.id.localeCompare(b.id));
  if (state.desc) shown.reverse();
  const total = shown.length;
  const balance = shown.reduce((sum,c) => sum + Number(c.balance),0);
  const grouped = new Map<string,ClientSummary[]>();
  if (state.view === "gallery") {
    const rows = shown.filter(c => c.photoBefore && c.photoAfter)
      .sort((a,b) => (b.photoDay ?? "").localeCompare(a.photoDay ?? ""));
    return { rows, total, balance, counts, sizes: { gallery: rows.length } as Record<string,number> };
  }
  for (const c of shown) {
    const key = state.view === "board" ? c.status : groupOf(state.group,c)[0];
    const rows = grouped.get(key);
    if (rows) rows.push(c);
    else grouped.set(key,[c]);
  }
  const groups = [...grouped].sort(([a],[b]) => a.localeCompare(b,"ru"));
  const sizes: Record<string,number> = Object.fromEntries(groups.map(([key,rows])=>[key,rows.length]));
  return { rows: groups.flatMap(([,rows])=>rows), total, balance, counts, sizes };
}
