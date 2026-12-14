/* Период и сравнение «Финансов» (D-028). Чистая логика дат: одна и та же на сервере и в окне выбора.
   Даты — строки YYYY-MM-DD, считаем в UTC, чтобы не зависеть от пояса браузера.
   Выбор хранится в адресе: готовый период словом (p=this-month — завтра покажет завтрашний месяц),
   свои даты — p=custom&from=…&to=…; сравнение — cmp=prev|month|year|custom|off (+ cfrom, cto); шаг — step=day|week|month. */

export type PresetKey = "today" | "yesterday" | "7d" | "30d" | "this-month" | "last-month" | "quarter" | "year" | "12m" | "all";
export type CompareMode = "prev" | "month" | "year" | "custom";
export type Step = "day" | "week" | "month";
export type Metric = "revenue" | "cash";
export type Range = { from: string; to: string };
export type PeriodState = {
  preset: PresetKey | "custom"; from: string; to: string;
  compare: CompareMode | null; cfrom: string | null; cto: string | null;
  step: Step; cumulative: boolean; metric: Metric; client: string | null;
};

export const presetList: { key: PresetKey; label: string }[] = [
  { key: "today", label: "Сегодня" }, { key: "yesterday", label: "Вчера" },
  { key: "7d", label: "7 дней" }, { key: "30d", label: "30 дней" },
  { key: "this-month", label: "Этот месяц" }, { key: "last-month", label: "Прошлый месяц" },
  { key: "quarter", label: "Этот квартал" }, { key: "year", label: "С начала года" },
  { key: "12m", label: "12 месяцев" }, { key: "all", label: "Всё время" },
];
export const compareList: { key: CompareMode; label: string; hint: string }[] = [
  { key: "prev", label: "Предыдущий период", hint: "Та же длина сразу перед выбранным; для месяца — те же дни прошлого месяца" },
  { key: "month", label: "Месяц назад", hint: "Те же числа прошлого месяца" },
  { key: "year", label: "Год назад", hint: "Те же числа прошлого года" },
  { key: "custom", label: "Свой отрезок", hint: "Любые даты, можно другой длины" },
];
export const stepList: { key: Step; label: string }[] = [
  { key: "day", label: "Дни" }, { key: "week", label: "Недели" }, { key: "month", label: "Месяцы" },
];
export const MAX_DAYS = 1100;

const day = (value: string) => new Date(value + "T00:00:00Z");
const iso = (date: Date) => date.toISOString().slice(0, 10);
export const validDate = (value: unknown): value is string =>
  typeof value === "string" && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) &&
  Number.isFinite(day(value).getTime()) && iso(day(value)) === value;
export const addDays = (value: string, days: number) => { const date = day(value); date.setUTCDate(date.getUTCDate() + days); return iso(date); };
export const monthStart = (value: string, offset = 0) => { const date = day(value.slice(0, 7) + "-01"); date.setUTCMonth(date.getUTCMonth() + offset); return iso(date); };
export const monthEnd = (value: string) => addDays(monthStart(value, 1), -1);
export const length = (range: Range) => Math.round((Date.parse(range.to) - Date.parse(range.from)) / 86_400_000) + 1;
const quarterStart = (value: string) => `${value.slice(0, 4)}-${String(Math.floor((Number(value.slice(5, 7)) - 1) / 3) * 3 + 1).padStart(2, "0")}-01`;

/** Те же числа на months месяцев раньше; 31-е в коротком месяце — последний день; конец месяца остаётся концом месяца. */
export function shiftMonths(range: Range, months: number): Range {
  const move = (value: string, isEnd: boolean) => {
    const start = monthStart(value, months);
    if (isEnd && value === monthEnd(value)) return monthEnd(start);
    const wanted = start.slice(0, 8) + value.slice(8);
    return validDate(wanted) ? wanted : monthEnd(start);
  };
  // Конец полного месяца сохраняется, но один день не превращается в интервал.
  const from = move(range.from, false);
  return { from, to: range.from === range.to ? from : move(range.to, true) };
}

export function presetRange(key: PresetKey, today: string, first: string): Range {
  switch (key) {
    case "today": return { from: today, to: today };
    case "yesterday": return { from: addDays(today, -1), to: addDays(today, -1) };
    case "7d": return { from: addDays(today, -6), to: today };
    case "30d": return { from: addDays(today, -29), to: today };
    case "this-month": return { from: monthStart(today), to: today };
    case "last-month": return { from: monthStart(today, -1), to: monthEnd(monthStart(today, -1)) };
    case "quarter": return { from: quarterStart(today), to: today };
    case "year": return { from: today.slice(0, 4) + "-01-01", to: today };
    case "12m": return { from: monthStart(today, -11), to: today };
    case "all": return { from: first < today ? first : today, to: today };
  }
}

/** Отрезок сравнения. «Предыдущий период» у календарных периодов — те же дни прошлого месяца, квартала, года, как в Shopify. */
export function compareRange(state: Pick<PeriodState, "preset" | "from" | "to" | "compare" | "cfrom" | "cto">): Range | null {
  if (!validDate(state.from) || !validDate(state.to) || state.from > state.to || state.preset === "all") return null;
  const range = { from: state.from, to: state.to };
  switch (state.compare) {
    case null: return null;
    case "custom": return validDate(state.cfrom) && validDate(state.cto) ? { from: state.cfrom, to: state.cto } : null;
    case "month": return shiftMonths(range, -1);
    case "year": return shiftMonths(range, -12);
    case "prev": {
      if (state.preset === "this-month" || state.preset === "last-month") return shiftMonths(range, -1);
      if (state.preset === "quarter") return shiftMonths(range, -3);
      if (state.preset === "year" || state.preset === "12m") return shiftMonths(range, -12);
      const days = length(range);
      return { from: addDays(range.from, -days), to: addDays(range.from, -1) };
    }
  }
}

export const defaultStep = (days: number): Step => days <= 62 ? "day" : days <= 210 ? "week" : "month";
export const stepAllowed = (step: Step, days: number) => step === "day" ? days <= 400 : step === "week" ? days >= 14 : days >= 45;

/** Разбор адреса страницы. Ошибка — текст для пользователя, состояние тогда не строится. */
export function readPeriod(params: Record<string, string | string[] | undefined>, today: string, first: string, fallback: PresetKey = "this-month", flexible = true):
  { state: PeriodState; error: null } | { state: null; error: string; from: string; to: string } {
  const one = (key: string) => { const value = params[key]; return typeof value === "string" ? value : undefined; };
  const presetParam = one("p");
  let preset: PeriodState["preset"] = presetList.some(item => item.key === presetParam) ? presetParam as PresetKey
    : presetParam === "custom" || one("from") || one("to") ? "custom" : fallback;
  let range: Range;
  if (preset === "custom") {
    const from = one("from") ?? "", asked = one("to") ?? "";
    if (!validDate(from) || !validDate(asked)) return { state: null, error: "Укажите обе даты периода полностью.", from, to: asked };
    // Будущее закрыто не только стрелкой, но и адресом и своими датами (находка T1 № 2): «по» обрезаем до сегодня.
    if (from > today) return { state: null, error: "Период ещё не наступил — данных нет. Выберите даты не позже сегодняшней.", from, to: asked };
    const to = asked > today ? today : asked;
    if (from > to) return { state: null, error: "Дата «по» раньше даты «с». Поменяйте их местами.", from, to };
    if (length({ from, to }) > MAX_DAYS) return { state: null, error: "Период длиннее трёх лет. Выберите короче.", from, to };
    range = { from, to };
    // Свои даты, совпавшие с готовым периодом, называем им: кнопка покажет «Этот месяц».
    const same = presetList.find(item => { const r = presetRange(item.key, today, first); return r.from === from && r.to === to; });
    if (same && !presetParam) preset = same.key;
  } else range = presetRange(preset, today, first);

  const cmpParam = one("cmp");
  // «Всё время» сравнивать не с чем (находка T1-20): сравнение выключено.
  const compare: CompareMode | null = cmpParam === "off" || preset === "all" ? null
    : flexible && compareList.some(item => item.key === cmpParam) ? cmpParam as CompareMode : "prev";
  let cfrom: string | null = null, cto: string | null = null;
  if (compare === "custom") {
    cfrom = one("cfrom") ?? ""; cto = one("cto") ?? "";
    if (!validDate(cfrom) || !validDate(cto)) return { state: null, error: "Укажите обе даты отрезка сравнения.", ...range };
    if (cfrom > cto) return { state: null, error: "В отрезке сравнения дата «по» раньше даты «с».", ...range };
    if (cfrom > today) return { state: null, error: "Отрезок сравнения ещё не наступил. Выберите прошлые даты.", ...range };
    if (cto > today) cto = today;
    if (length({ from: cfrom, to: cto }) > MAX_DAYS) return { state: null, error: "Отрезок сравнения длиннее трёх лет.", ...range };
  }
  const days = length(range);
  const stepParam = one("step") as Step | undefined;
  const step = stepParam && stepList.some(item => item.key === stepParam) && stepAllowed(stepParam, days) ? stepParam : defaultStep(days);
  const client = one("client") || null;
  return { state: { preset, ...range, compare, cfrom, cto, step, cumulative: one("cum") !== "0", metric: one("m") === "cash" ? "cash" : "revenue", client }, error: null };
}

/** Адрес страницы отчёта («Финансы» или «Аналитика») по состоянию; лишнее (значения по умолчанию) не пишем. */
export function periodHref(state: PeriodState, change: Partial<PeriodState> = {}, base = "/cabinet/finances") {
  const next = { ...state, ...change };
  const query = new URLSearchParams();
  if (next.preset === "custom") { query.set("p", "custom"); query.set("from", next.from); query.set("to", next.to); }
  // У «Аналитики» свой период по умолчанию (12 месяцев), поэтому там готовый период пишется всегда.
  else if (next.preset !== "this-month" || base !== "/cabinet/finances") query.set("p", next.preset);
  if (next.compare === null) query.set("cmp", "off");
  else if (next.compare !== "prev") query.set("cmp", next.compare);
  if (next.compare === "custom" && next.cfrom && next.cto) { query.set("cfrom", next.cfrom); query.set("cto", next.cto); }
  if (next.step !== defaultStep(length(next))) query.set("step", next.step);
  if (!next.cumulative) query.set("cum", "0");
  if (next.metric !== "revenue") query.set("m", next.metric);
  if (next.client) query.set("client", next.client);
  // Пустой адрес оставлен меню: по нему страница открывает последний выбор с устройства (глава «Период и сравнение», «Запоминание»).
  const text = query.toString() || "p=this-month";
  return base + "?" + text;
}

/** Сдвиг периода на его длину (стрелки ‹ ›). Месяц двигается месяцем. Будущее закрыто. */
export function shiftPeriod(state: PeriodState, direction: -1 | 1, today: string): PeriodState | null {
  const whole = state.from.endsWith("-01") && (state.to === monthEnd(state.to) || ["this-month", "quarter", "year", "12m"].includes(state.preset));
  const months = whole ? (Number(state.to.slice(0, 4)) * 12 + Number(state.to.slice(5, 7))) - (Number(state.from.slice(0, 4)) * 12 + Number(state.from.slice(5, 7))) + 1 : 0;
  let next: Range;
  if (whole) {
    const moved = shiftMonths({ from: state.from, to: monthEnd(state.to) }, direction * months);
    next = moved;
  } else {
    const days = length(state);
    next = { from: addDays(state.from, direction * days), to: addDays(state.to, direction * days) };
  }
  if (next.from > today) return null;
  if (next.to > today) next.to = today;
  const days = length(next);
  return { ...state, ...next, preset: "custom", step: stepAllowed(state.step, days) ? state.step : defaultStep(days) };
}

/** Корзины графика: дни, недели (по 7 дней от начала отрезка) или календарные месяцы. Выравнивание — по номеру корзины. */
export function buckets(range: Range, step: Step): Range[] {
  const out: Range[] = [];
  if (step === "day") for (let d = range.from; d <= range.to; d = addDays(d, 1)) out.push({ from: d, to: d });
  else if (step === "week") for (let d = range.from; d <= range.to; d = addDays(d, 7)) out.push({ from: d, to: addDays(d, 6) < range.to ? addDays(d, 6) : range.to });
  else for (let d = range.from; d <= range.to; d = monthStart(d, 1)) out.push({ from: d, to: monthEnd(d) < range.to ? monthEnd(d) : range.to });
  return out;
}

const gen = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
const abbr = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
const nom = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const m = (value: string) => Number(value.slice(5, 7)) - 1;
const d = (value: string) => Number(value.slice(8));

/** «1–23 ноября», «28 сентября – 4 октября», «1 декабря 2025 – 23 ноября 2026». Год — если он не текущий или отрезок через год. */
/** Подпись отрезка. whole — целый месяц назвать месяцем («Октябрь») — только для заголовков; в подписях сравнения
    («с …», «к …», «пунктир — …») всегда даты: «1–30 сентября» (находка T1 № 9: «Сравнение с Сентябрь»). */
export function rangeText(range: Range, today: string, short = false, whole = true) {
  const names = short ? abbr : gen;
  const year = range.from.slice(0, 4) !== range.to.slice(0, 4) || range.to.slice(0, 4) !== today.slice(0, 4);
  const tail = (value: string) => year ? ` ${value.slice(0, 4)}` : "";
  if (range.from === range.to) return `${d(range.from)} ${names[m(range.from)]}${tail(range.to)}`;
  if (range.from.slice(0, 7) === range.to.slice(0, 7)) {
    if (d(range.from) === 1 && range.to === monthEnd(range.to) && !short && whole) return `${nom[m(range.to)]}${tail(range.to)}`;
    return `${d(range.from)}–${d(range.to)} ${names[m(range.to)]}${tail(range.to)}`;
  }
  const yearFrom = range.from.slice(0, 4) !== range.to.slice(0, 4) ? ` ${range.from.slice(0, 4)}` : "";
  return `${d(range.from)} ${names[m(range.from)]}${yearFrom} – ${d(range.to)} ${names[m(range.to)]}${tail(range.to)}`;
}
export const bucketLabel = (range: Range, step: Step) => step === "month"
  ? abbr[m(range.from)].replace("мая", "май") + (range.from.slice(5, 7) === "01" ? ` ${range.from.slice(2, 4)}` : "")
  : `${d(range.from)} ${abbr[m(range.from)]}`;
export const daysText = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "день" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "дня" : "дней"}`;
export const presetLabel = (key: PeriodState["preset"]) => presetList.find(item => item.key === key)?.label ?? "Свои даты";

/** Подпись сравнения в строке периода (D-038): «Сравнение с 1–23 октября»; при разной длине — длины отрезков.
    perDay — плитки считают проценты в среднем за день («Финансы»). */
export function compareCaption(state: Range, cmp: Range | null, today: string, perDay = false) {
  if (!cmp) return "Сравнение выключено";
  const a = length(state), b = length(cmp);
  const base = `Сравнение с ${rangeText(cmp, today, false, false)}`;
  return a === b ? base : `${base} · отрезки разной длины: ${daysText(a)} и ${daysText(b)}${perDay ? ", главное — в среднем за день" : ""}`;
}
