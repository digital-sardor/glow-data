"use client";

import { useCan } from "../../../features/tier/client";
import { rememberPref } from "../../../lib/remember-pref";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Icon, Select, Sheet } from "../../../components/ui";
import {
  addDays, compareList, compareRange, daysText, length, MAX_DAYS, monthStart, periodHref, presetLabel, presetList, presetRange,
  rangeText, validDate, defaultStep, stepAllowed, type CompareMode, type PeriodState, type PresetKey, type Range,
} from "../../../lib/periods";

/* Выбор периода и сравнения (D-028, глава книги «Период и сравнение»). Кнопка показывает период и с чем сравниваем,
   стрелки по бокам сдвигают период на его длину. Окно: готовые периоды, календарь (два месяца на ноутбуке, один на телефоне),
   ввод дат с клавиатуры, сравнение отдельным выключателем: предыдущий период, месяц назад, год назад, свой отрезок.
   «Применить» пишет выбор в адрес страницы — отчёт только читает данные. */

const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const months = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
type Draft = Omit<PeriodState, "step" | "cumulative" | "metric"> & { compareOn: boolean; mode: CompareMode };

/** Ввод даты с клавиатуры «ДД.ММ.ГГГГ» вместо системного поля браузера (глава книги «Период и сравнение»).
    Принимает и запись «ГГГГ-ММ-ДД». Пока дата неполная, наружу уходит пустая строка — сводка просит указать её полностью. */
const toText = (iso: string | null) => iso && /^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : "";
function parseDay(text: string) {
  const value = text.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (iso) return validDate(value) ? value : "";
  const ru = /^(\d{1,2})[.\/ ](\d{1,2})[.\/ ](\d{4})$/.exec(value);
  if (!ru) return "";
  const out = `${ru[3]}-${ru[2].padStart(2, "0")}-${ru[1].padStart(2, "0")}`;
  return validDate(out) ? out : "";
}
function DayField({ label, aria, value, onValue }: { label: string; aria: string; value: string | null; onValue: (iso: string) => void }) {
  const [text, setText] = useState(toText(value));
  useEffect(() => { if (parseDay(text) !== (value ?? "")) setText(toText(value)); }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <label className="pp-field"><span aria-hidden="true">{label}</span>
    <span className="pp-input"><input className="input" inputMode="numeric" autoComplete="off" placeholder="ДД.ММ.ГГГГ" maxLength={10}
      aria-label={`${aria}, ДД.ММ.ГГГГ`} value={text}
      onChange={event => {
        let next = event.target.value.replace(/[^\d.\-/ ]/g, "");
        // Точки ставятся сами: «23112026» → «23.11.2026».
        if (/^\d{3,8}$/.test(next)) next = [next.slice(0, 2), next.slice(2, 4), next.slice(4)].filter(Boolean).join(".");
        setText(next); onValue(parseDay(next));
      }} /><Icon name="today" className="pp-input-ico" /></span></label>;
}

function monthGrid(month: string) {
  const first = new Date(month + "T00:00:00Z");
  const lead = (first.getUTCDay() + 6) % 7;
  const cells: (string | null)[] = Array.from({ length: lead }, () => null);
  for (let d = month; d.slice(0, 7) === month.slice(0, 7); d = addDays(d, 1)) cells.push(d);
  while (cells.length % 7) cells.push(null);
  return cells;
}

export function PeriodPicker({ today, first, state, compare, client, prev, next, base }: {
  today: string; first: string; state: PeriodState | null; compare: Range | null;
  client: string | null; prev: string | null; next: string | null; /** Страница отчёта; по умолчанию «Финансы». */ base?: string;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const canFlex = useCan("flexibleComparison");
  const modes = canFlex ? compareList : compareList.filter(item => item.key === "prev");
  const initial = (): Draft => ({
    preset: state?.preset ?? "this-month", from: state?.from ?? presetRange("this-month", today, first).from, to: state?.to ?? today,
    compare: state?.compare ?? "prev", cfrom: compare?.from ?? null, cto: compare?.to ?? null, client,
    compareOn: state ? state.compare !== null : true, mode: canFlex ? state?.compare ?? "prev" : "prev",
  });
  const [draft, setDraft] = useState<Draft>(initial);
  const [target, setTarget] = useState<"main" | "compare">("main");
  const [anchor, setAnchor] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [focus, setFocus] = useState(today);
  const [view, setView] = useState(monthStart(today, -1));
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const fresh = initial();
    setDraft(fresh); setTarget("main"); setAnchor(null); setHover(null); setFocus(fresh.to);
    setView(monthStart(fresh.to, fresh.from.slice(0, 7) === fresh.to.slice(0, 7) ? -1 : -1));
  }, [open]);

  const main: Range = { from: draft.from, to: draft.to };
  const cmp: Range | null = draft.compareOn ? compareRange({ ...draft, compare: draft.mode }) : null;
  const error = !validDate(draft.from) || !validDate(draft.to) ? "Укажите обе даты периода полностью."
    : draft.from > draft.to ? "Дата «по» раньше даты «с». Поменяйте их местами."
    : draft.to > today ? "Будущие дни ещё не наступили — выберите дату не позже сегодняшней."
    : length(main) > MAX_DAYS ? "Период длиннее трёх лет. Выберите короче."
    : draft.compareOn && draft.mode === "custom" && (!draft.cfrom || !draft.cto) ? "Выберите отрезок сравнения на календаре или введите даты."
    : draft.compareOn && draft.mode === "custom" && draft.cfrom! > draft.cto! ? "В отрезке сравнения дата «по» раньше даты «с»."
    : null;
  const unequal = cmp !== null && !error && length(cmp) !== length(main);

  function setPreset(key: PresetKey) {
    const range = presetRange(key, today, first);
    setDraft(d => ({ ...d, preset: key, ...range }));
    setTarget("main"); setAnchor(null); setFocus(range.to); setView(monthStart(range.to, -1));
  }
  function setMain(range: Range) { setDraft(d => ({ ...d, preset: "custom", ...range })); }
  function setCompare(range: Range) { setDraft(d => ({ ...d, compareOn: true, mode: "custom", cfrom: range.from, cto: range.to })); }
  function pick(dateValue: string) {
    if (dateValue > today) return;
    if (!anchor) {
      setAnchor(dateValue);
      (target === "main" ? setMain : setCompare)({ from: dateValue, to: dateValue });
      return;
    }
    const range = anchor <= dateValue ? { from: anchor, to: dateValue } : { from: dateValue, to: anchor };
    (target === "main" ? setMain : setCompare)(range);
    setAnchor(null); setHover(null);
  }

  // Что подсвечивать: при выборе второго края — отрезок до наведения.
  const live = anchor && hover ? (anchor <= hover ? { from: anchor, to: hover } : { from: hover, to: anchor }) : null;
  const shownMain = target === "main" && live ? live : main;
  const shownCmp = target === "compare" && live ? live : cmp;

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    const moves: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let nextDay: string | null = null;
    if (event.key in moves) nextDay = addDays(focus, moves[event.key]);
    else if (event.key === "PageUp") nextDay = addDays(monthStart(focus, -1), Number(focus.slice(8)) - 1);
    else if (event.key === "PageDown") nextDay = addDays(monthStart(focus, 1), Number(focus.slice(8)) - 1);
    else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); pick(focus); return; }
    else if (event.key === "Escape" && anchor) { event.stopPropagation(); setAnchor(null); setHover(null); return; }
    if (!nextDay) return;
    event.preventDefault();
    if (nextDay.slice(0, 7) > monthStart(view, 1).slice(0, 7)) setView(monthStart(nextDay, -1));
    if (nextDay < view) setView(monthStart(nextDay));
    setFocus(nextDay);
    if (anchor) setHover(nextDay);
    requestAnimationFrame(() => grid.current?.querySelector<HTMLElement>(`[data-day="${nextDay}"]`)?.focus());
  }

  function apply() {
    if (error) return;
    const days = length(main);
    const nextState: PeriodState = {
      preset: draft.preset, from: draft.from, to: draft.to,
      compare: draft.compareOn ? draft.mode : null, cfrom: draft.compareOn && draft.mode === "custom" ? draft.cfrom : null,
      cto: draft.compareOn && draft.mode === "custom" ? draft.cto : null,
      step: state && stepAllowed(state.step, days) && length(state) === days ? state.step : defaultStep(days),
      cumulative: state?.cumulative ?? true, metric: state?.metric ?? "revenue", client: draft.client,
    };
    setOpen(false);
    router.push(periodHref(nextState, {}, base));
  }

  const label = state ? (state.preset === "custom" ? rangeText(state, today, true) : presetLabel(state.preset)) : "Период";
  const sub = !state ? "Выберите даты" : compare ? `${state.preset === "custom" ? "" : rangeText(state, today, true) + " · "}к ${rangeText(compare, today, true)}` : `${state.preset === "custom" ? "" : rangeText(state, today, true) + " · "}без сравнения`;
  const summary = error ?? `${rangeText(main, today)} · ${daysText(length(main))}${cmp ? ` — к ${rangeText(cmp, today, false, false)}${unequal ? ` · ${daysText(length(cmp))}` : ""}` : ""}`;

  const monthsShown = useMemo(() => [view, monthStart(view, 1)], [view]);
  const inRange = (value: string, range: Range | null) => Boolean(range && value >= range.from && value <= range.to);

  return <>
    <div className="period-trigger-row">
      {prev ? <Link prefetch={false} className="icon-btn period-step" href={prev} aria-label="Предыдущий период" scroll={false}><Icon name="chevron-left" /></Link>
        : <span className="icon-btn period-step is-off" aria-hidden="true" title="Раньше данных нет"><Icon name="chevron-left" /></span>}
      <button type="button" className="period-trigger" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(true)}
        aria-label={`Период: ${label}. ${sub}. Изменить период и сравнение`}>
        <Icon name="today" />
        {/* Название и даты: на ноутбуке одной строкой («Этот месяц · 1–23 ноя»), на телефоне двумя (D-036, D-038).
            Сравнение — подписью в том же ряду, а не третьей строкой кнопки. */}
        <span className="period-trigger-text"><b>{label}</b>
          {!state ? <small>Выберите даты</small> : state.preset !== "custom" && <small>{rangeText(state, today, true)}</small>}
        </span>
        <Icon name="chevron-down" className="period-trigger-chev" />
      </button>
      {next ? <Link prefetch={false} className="icon-btn period-step" href={next} aria-label="Следующий период" scroll={false}><Icon name="chevron-right" /></Link>
        : <span className="icon-btn period-step is-off" aria-hidden="true" title="Будущее ещё не наступило"><Icon name="chevron-right" /></span>}
    </div>

    <Sheet open={open} onClose={() => setOpen(false)} title="Период и сравнение" wide>
      <div className="pp">
        <nav className="pp-presets" aria-label="Готовые периоды">
          {presetList.map(item => <button key={item.key} type="button" className="chip" aria-pressed={draft.preset === item.key}
            onClick={() => setPreset(item.key)}>{item.label}</button>)}
          <button type="button" className="chip" aria-pressed={draft.preset === "custom"} onClick={() => { setDraft(d => ({ ...d, preset: "custom" })); setTarget("main"); }}>Свои даты</button>
        </nav>

        <div className="pp-body">
        <div className="pp-main">
          <div className="pp-fields">
            <DayField label="С" aria="Период с" value={draft.from} onValue={iso => setMain({ from: iso, to: draft.to })} />
            <span className="pp-dash" aria-hidden="true">—</span>
            <DayField label="По" aria="Период по" value={draft.to} onValue={iso => setMain({ from: draft.from, to: iso })} />
          </div>
          <div className="pp-cal-head">
            {draft.compareOn && draft.mode === "custom" ? <div className="seg pp-target" role="group" aria-label="Что выбираем на календаре">
              <button type="button" aria-pressed={target === "main"} onClick={() => { setTarget("main"); setAnchor(null); }}><i className="pp-key pp-key-main" />Период</button>
              <button type="button" aria-pressed={target === "compare"} onClick={() => { setTarget("compare"); setAnchor(null); }}><i className="pp-key pp-key-cmp" />Сравнение</button>
            </div> : <span className="pp-hint">{anchor ? "Выберите второй край" : "Нажмите на первый и последний день"}</span>}
            <div className="pp-nav">
              <button type="button" className="icon-btn" aria-label="Месяц назад" onClick={() => setView(v => monthStart(v, -1))}><Icon name="chevron-left" /></button>
              <button type="button" className="icon-btn" aria-label="Месяц вперёд" disabled={monthStart(view, 1) >= monthStart(today)} onClick={() => setView(v => monthStart(v, 1))}><Icon name="chevron-right" /></button>
            </div>
          </div>
          <div className="pp-cals" ref={grid} onKeyDown={keys} onPointerLeave={() => setHover(null)}>
            {monthsShown.map((month, index) => <div key={month} className={index === 0 ? "pp-cal pp-cal-first" : "pp-cal"}>
              <b className="pp-month">{months[Number(month.slice(5, 7)) - 1]} {month.slice(0, 4)}</b>
              <div className="pp-grid" role="grid" aria-label={`${months[Number(month.slice(5, 7)) - 1]} ${month.slice(0, 4)}`}>
                <div role="row" className="pp-row">{weekdays.map(w => <span key={w} role="columnheader" className="pp-wd">{w}</span>)}</div>
                {Array.from({ length: monthGrid(month).length / 7 }, (_, row) => <div role="row" className="pp-row" key={row}>
                  {monthGrid(month).slice(row * 7, row * 7 + 7).map((value, cell) => {
                    if (!value) return <span key={cell} role="gridcell" className="pp-pad" />;
                    const future = value > today;
                    const isMain = inRange(value, shownMain), isCmp = inRange(value, shownCmp);
                    const edge = value === shownMain.from || value === shownMain.to;
                    const cmpEdge = shownCmp && (value === shownCmp.from || value === shownCmp.to);
                    return <span key={value} role="gridcell" aria-selected={isMain || undefined}
                      className={["pp-cell", isMain && "in-main", edge && "is-edge", isMain && value === shownMain.from && "is-start", isMain && value === shownMain.to && "is-end",
                        isCmp && "in-cmp", cmpEdge && "is-cmp-edge"].filter(Boolean).join(" ")}>
                      <button type="button" className={value === today ? "pp-day is-today" : "pp-day"} data-day={value} disabled={future}
                        tabIndex={value === focus ? 0 : -1}
                        aria-label={`${Number(value.slice(8))} ${months[Number(value.slice(5, 7)) - 1].toLowerCase()}${future ? ", будущее" : ""}${isCmp ? ", сравнение" : ""}`}
                        onClick={() => { setFocus(value); pick(value); }} onPointerEnter={() => anchor && setHover(value)}>
                        {Number(value.slice(8))}
                      </button>
                    </span>;
                  })}
                </div>)}
              </div>
            </div>)}
          </div>
        </div>

        <div className="pp-compare">
          <button type="button" role="switch" aria-checked={draft.compareOn} className="switch-row"
            onClick={() => setDraft(d => ({ ...d, compareOn: !d.compareOn }))}>
            <span className="switch-text"><b>Сравнить</b><small>{draft.compareOn ? "Плитки покажут проценты, на графике — пунктир" : "Плитки без процентов"}</small></span>
            <span className="switch" aria-hidden="true"><i /></span>
          </button>
          {draft.compareOn && <>
            <div className="pp-modes" role="radiogroup" aria-label="С чем сравнить">
              {modes.map(item => <button key={item.key} type="button" role="radio" aria-checked={draft.mode === item.key} className="chip" title={item.hint}
                onClick={() => {
                  setDraft(d => ({ ...d, mode: item.key, ...(item.key === "custom" && !d.cfrom ? (() => { const r = compareRange({ ...d, compare: "prev" })!; return { cfrom: r.from, cto: r.to }; })() : {}) }));
                  setTarget(item.key === "custom" ? "compare" : "main"); setAnchor(null);
                }}>{item.label}</button>)}
            </div>
            {draft.mode === "custom" && <div className="pp-fields">
              <DayField label="Сравнить с" aria="Сравнить с" value={draft.cfrom} onValue={iso => setCompare({ from: iso, to: draft.cto ?? iso })} />
              <span className="pp-dash" aria-hidden="true">—</span>
              <DayField label="по" aria="Сравнить по" value={draft.cto} onValue={iso => setCompare({ from: draft.cfrom ?? iso, to: iso })} />
            </div>}
            {unequal && <p className="pp-note"><Icon name="info" />Отрезки разной длины: {daysText(length(main))} и {daysText(length(cmp!))}. Проценты покажем в среднем за день, итог в сумме — справкой.</p>}
          </>}
        </div>

        <div className="pp-foot">
          <p className={error ? "pp-summary is-error" : "pp-summary"} role={error ? "alert" : undefined} aria-live="polite">{error && <Icon name="error" />}{summary}</p>
          <div className="pp-actions">
            <button type="button" className="btn" onClick={() => setOpen(false)}>Отмена</button>
            <button type="button" className="btn btn-primary" onClick={apply} disabled={Boolean(error)}>Применить</button>
          </div>
        </div>
        </div>
      </div>
    </Sheet>
  </>;
}

/** Фильтр по клиенту — рядом с кнопкой периода, а не внутри окна: меняет отчёт сразу. */
export function ClientFilter({ state, clients, client }: { state: PeriodState; clients: { id: string; name: string }[]; client: string | null }) {
  const router = useRouter();
  if (!clients.length) return null;
  return <label className="ui-field period-client-filter">
    <span className="visually-hidden">По клиенту</span>
    <Select value={client ?? ""} onChange={event => router.push(periodHref({ ...state, client: event.target.value || null }), { scroll: false })}>
      <option value="">Весь кабинет</option>
      {clients.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </Select>
  </label>;
}

/** Последний выбор периода — в кабинете (D-043): сервер откроет его на любом устройстве без мигания. Клиент не запоминается. */
export function RememberPeriod({ prefKey, saved, query }: { prefKey: string; saved: string | null; query: string }) {
  useEffect(() => { if (query !== saved) rememberPref(prefKey, query); }, [prefKey, saved, query]);
  return null;
}

/** Keep a restored period shareable without downloading the document a second time. */
export function RestorePeriod({ restored, path }: { restored: string; path: string }) {
  useEffect(() => {
    if (restored && !window.location.search) {
      window.history.replaceState(window.history.state, "", window.location.pathname + "?" + restored + window.location.hash);
    }
  }, [restored]);
  return restored ? <noscript><meta httpEquiv="refresh" content={`0;url=${path}?${restored}`} /></noscript> : null;
}
