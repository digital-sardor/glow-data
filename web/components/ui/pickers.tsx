"use client";

/* Свои выпадающий список, календарь и лист снизу (ui-kit-spec: «Лист снизу», «Меню»).
   Настоящие <select> и <input type="date"> остаются в разметке: они отправляют форму, держат подпись поля
   и работают с клавиатурой и экранным диктором. Своё — только лицо и всплывающий выбор:
   на ноутбуке — меню под полем, на телефоне — лист снизу. */

import {
  Children, isValidElement, useCallback, useEffect, useId, useLayoutEffect, useRef, useState,
  type InputHTMLAttributes, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject, type SelectHTMLAttributes,
} from "react";
import { createPortal } from "react-dom";
import { Icon } from "./icon";

const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(" ");
/** Телефон: касание или узкий экран — выбор листом снизу. */
const touchLike = () => typeof window !== "undefined" &&
  (window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 700);

/** Записывает значение в настоящее поле так, чтобы React и форма увидели обычное изменение. */
function setNative(element: HTMLInputElement | HTMLSelectElement, value: string) {
  const proto = element instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(element, value);
  element.dispatchEvent(new Event("input", { bubbles: true }));
  element.dispatchEvent(new Event("change", { bubbles: true }));
}

/* ---------- всплывающее окно у поля ---------- */
/** Меню и календарь на ноутбуке выводятся в самый верхний слой (в body), а не внутри карточки:
    иначе соседняя карточка или лист со своим слоем рисуются поверх, а прокрутка листа обрезает окно
    (замечание владельца 23.11: календарь «День расписания» открывался под карточкой «Записи»).
    Окно привязано к полю, следует за прокруткой, при нехватке места снизу открывается вверх и не выходит за край экрана. */
export function Floating({ anchor, pop, className, children, label, role, id, matchWidth, prefer = "down" }: {
  anchor: RefObject<HTMLElement | null>; pop: RefObject<HTMLElement | null>; className: string; children: ReactNode;
  label?: string; role?: string; id?: string; matchWidth?: boolean; prefer?: "up" | "down";
}) {
  const [place, setPlace] = useState<{ top: number; left: number; minWidth?: number; maxHeight?: number; up: boolean } | null>(null);
  useLayoutEffect(() => {
    const gap = 6, edge = 8;
    const update = () => {
      const field = anchor.current?.getBoundingClientRect();
      const node = pop.current;
      if (!field || !node) return;
      const minWidth = matchWidth ? Math.min(innerWidth - edge * 2, Math.max(field.width, 220)) : undefined;
      if (minWidth) node.style.minWidth = `${minWidth}px`;
      // Измеряем с ограничением из CSS и возвращаем прежнее значение до сверки React.
      const previous = node.style.maxHeight;
      node.style.maxHeight = "";
      const width = node.offsetWidth, natural = node.offsetHeight;
      node.style.maxHeight = previous;
      const below = innerHeight - field.bottom - gap - edge, above = field.top - gap - edge;
      const up = prefer === "up" ? natural <= above || above > below : natural > below && above > below;
      const room = Math.max(0, Math.min(innerHeight - 2 * edge, up ? above : below));
      const height = Math.min(natural, room);
      const top = Math.max(edge, Math.min(innerHeight - height - edge, up ? field.top - gap - height : field.bottom + gap));
      const left = Math.min(Math.max(field.left, edge), innerWidth - width - edge);
      setPlace({ top, left: Math.max(left, edge), minWidth, maxHeight: natural > room ? room : undefined, up });
    };
    update();
    const scroll = (event: Event) => {
      if (event.target instanceof Node && pop.current?.contains(event.target)) return;
      update();
    };
    addEventListener("scroll", scroll, true);
    addEventListener("resize", update);
    return () => { removeEventListener("scroll", scroll, true); removeEventListener("resize", update); };
  }, [anchor, pop, matchWidth, prefer]);
  if (typeof document === "undefined") return null;
  return createPortal(<div ref={pop as RefObject<HTMLDivElement>} className={cx(className, "is-floating", place?.up && "is-up")} role={role} id={id} aria-label={label}
    style={{ top: place?.top ?? 0, left: place?.left ?? 0, minWidth: place?.minWidth, maxHeight: place?.maxHeight, visibility: place ? undefined : "hidden" }}>
    {children}
  </div>, document.body);
}

/* ---------- лист снизу ---------- */
export function Sheet({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode;
  /** Шире на ноутбуке: окно выбора периода с двумя месяцами. */ wide?: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  const opener = useRef<Element | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; t: number; dy: number; axis: "x"|"y"|null } | null>(null);
  const closeTimer = useRef<number | null>(null);
  const [leaving, setLeaving] = useState(false);
  const headingId = useId();

  const close = useCallback(() => {
    if (closeTimer.current !== null || panel.current?.querySelector('form[aria-busy="true"]')) return;
    if (panel.current?.querySelector("form[data-unsaved]") &&
      !window.confirm("В форме остались несохранённые изменения. Закрыть без сохранения?")) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { onClose(); return; }
    setLeaving(true);
    closeTimer.current = window.setTimeout(() => {
      closeTimer.current = null;
      setLeaving(false);
      onClose();
    }, 200);
  }, [onClose]);

  useEffect(() => {
    if (!open) return;
    setLeaving(false);
    opener.current = document.activeElement;
    // Фокус — на выбранный пункт списка или на сам лист: поле ввода не открывает клавиатуру само.
    // Т3-18: в листе «Новое…» курсор сразу в первом поле, как в листах iOS. A-017 (без автофокуса на касании) отклонено.
    const target = panel.current?.querySelector<HTMLElement>("[data-autofocus], [role='option'][tabindex='0'], [role='gridcell'] [tabindex='0']");
    (target ?? panel.current)?.focus({ preventScroll: true });
    if (target?.matches('[role="option"]')) target.scrollIntoView({ block: "nearest" });
    // На телефоне клавиатура может уменьшить только видимую часть окна.
    // Не меняем масштаб и не вмешиваемся в увеличение жестом.
    const viewport = window.visualViewport;
    const layer = panel.current?.parentElement;
    let frame = 0;
    function fitViewport() {
      if (!viewport || !layer) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        layer.toggleAttribute("data-compact-viewport", viewport.height < 240 && Math.abs(viewport.scale-1)<0.01);
        if (Math.abs(viewport.scale - 1) > 0.01 || viewport.height >= window.innerHeight - 1) {
          layer.style.removeProperty("--visible-height");
          layer.style.removeProperty("--visible-top");
          return;
        }
        layer.style.setProperty("--visible-height", viewport.height + "px");
        layer.style.setProperty("--visible-top", viewport.offsetTop + "px");
        const input = document.activeElement;
        if (input instanceof HTMLElement && layer.contains(input) && input.matches("input,textarea,select")) {
          input.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
      });
    }
    fitViewport();
    viewport?.addEventListener("resize", fitViewport);
    viewport?.addEventListener("scroll", fitViewport);
    const scroll = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      if (closeTimer.current !== null) window.clearTimeout(closeTimer.current);
      closeTimer.current = null;
      drag.current = null;
      viewport?.removeEventListener("resize", fitViewport);
      viewport?.removeEventListener("scroll", fitViewport);
      cancelAnimationFrame(frame);
      document.documentElement.style.overflow = scroll;
      (opener.current as HTMLElement | null)?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open || typeof document === "undefined") return null;

  function keys(event: KeyboardEvent) {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    // События дочернего портала всплывают через дерево React.
    if (event.target instanceof Element && event.target.closest(".sheet-layer") !== event.currentTarget) return;
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); close(); }
    if (event.key === "Tab" && panel.current) {
      // Фокус не уходит из листа, пока он открыт.
      const items = [...panel.current.querySelectorAll<HTMLElement>(
        "a[href],button,input:not([type=hidden]),select,textarea,summary,[contenteditable=true],[tabindex]"
      )].filter(item => item.tabIndex >= 0 && !item.matches(":disabled") && !item.closest("[inert]") &&
        item.getClientRects().length && getComputedStyle(item).visibility === "visible");
      const first = items[0], last = items.at(-1);
      if (!first || !last) { event.preventDefault(); panel.current.focus(); return; }
      if (document.activeElement === panel.current || (event.shiftKey ? document.activeElement === first : document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
  }
  // Тянется пальцем за шапку: вниз — свободно, вверх — с сопротивлением; закрытие после 35 % высоты или быстрого рывка.
  function down(event: PointerEvent) {
    if (event.pointerType === "mouse" || !event.isPrimary || drag.current || leaving ||
        (event.target as Element).closest("button,a,input")) return;
    drag.current = { id: event.pointerId, x:event.clientX, y: event.clientY, t: performance.now(), dy: 0, axis:null };
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
  }
  function move(event: PointerEvent) {
    if (drag.current?.id !== event.pointerId || !panel.current) return;
    const dy = event.clientY - drag.current.y;
    const dx=event.clientX-drag.current.x;
    if(!drag.current.axis && Math.max(Math.abs(dx),Math.abs(dy))>=8)
      drag.current.axis=Math.abs(dy)>Math.abs(dx)*1.2?"y":"x";
    if(drag.current.axis!=="y")return;
    drag.current.dy = dy;
    if(window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    panel.current.parentElement?.style.setProperty("--sheet-dim",String(Math.max(.32,1-Math.max(0,dy)/panel.current.offsetHeight)));
    panel.current.style.transition = "none";
    panel.current.style.transform = `translateY(${dy > 0 ? dy : dy * 0.2}px)`;
  }
  function up(event: PointerEvent) {
    if (drag.current?.id !== event.pointerId || !panel.current) return;
    const { dy, t } = drag.current;
    drag.current = null;
    const speed = dy / Math.max(1, performance.now() - t);
    panel.current.parentElement?.style.removeProperty("--sheet-dim");
    panel.current.style.transition = "";
    panel.current.style.transform = "";
    if (event.type === "pointerup" && (dy > panel.current.offsetHeight * 0.35 || (dy > 44 && speed > 0.55))) close();
  }

  return createPortal(<div className={cx("sheet-layer", leaving && "is-leaving")} onKeyDown={keys}>
    <button type="button" className="sheet-backdrop" aria-label="Закрыть" tabIndex={-1} onClick={close} data-close />
    <div ref={panel} className={cx("sheet", wide && "sheet-wide")} role="dialog" aria-modal="true" aria-labelledby={headingId} tabIndex={-1}>
      <div className="sheet-head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
        <span className="sheet-grip" aria-hidden="true" />
        <h2 id={headingId}>{title}</h2>
        <button type="button" className="icon-btn" aria-label="Закрыть" onClick={close} data-close><Icon name="close" /></button>
      </div>
      <div className="sheet-body">{children}</div>
    </div>
  </div>, document.body);
}

/* ---------- выпадающий список ---------- */
type Choice = { value: string; label: string; disabled: boolean };
const textOf = (node: ReactNode): string => Children.toArray(node).map(item =>
  typeof item === "string" || typeof item === "number" ? String(item) : isValidElement<{ children?: ReactNode }>(item) ? textOf(item.props.children) : "").join("");

export function Select({ children, face, wrap, className, onChange, onKeyDown, onMouseDown, ...props }:
  SelectHTMLAttributes<HTMLSelectElement> & {
    /** Своё лицо поля (например, карточка партии); настоящий список тогда прозрачен поверх него. Без лица видно само поле. */
    face?: ReactNode; wrap?: string;
  }) {
  const select = useRef<HTMLSelectElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const choices: Choice[] = Children.toArray(children).filter(isValidElement).map(item => {
    const option = item as React.ReactElement<{ value?: string | number; children?: ReactNode; disabled?: boolean }>;
    const label = textOf(option.props.children);
    return { value: String(option.props.value ?? label), label, disabled: Boolean(option.props.disabled) };
  });
  const [current, setCurrent] = useState("");
  const [mode, setMode] = useState<"menu" | "sheet" | null>(null);
  const [active, setActive] = useState(0);
  const listId = useId();
  const typed = useRef({ text: "", at: 0 });
  const menu = useRef<HTMLElement | null>(null);

  const sync = useCallback(() => setCurrent(select.current?.value ?? ""), []);
  useEffect(sync, [sync, props.value, children]);

  const open = () => {
    if (props.disabled) return;
    typed.current = { text: "", at: 0 };
    const index = choices.findIndex(item => !item.disabled && item.value === select.current?.value);
    setActive(index < 0 ? step(-1, 1) : index);
    setMode(touchLike() ? "sheet" : "menu");
  };
  const choose = (value: string) => {
    if (select.current && select.current.value !== value) setNative(select.current, value);
    setMode(null);
    select.current?.focus({ preventScroll: true });
  };

  useEffect(() => {
    if (mode !== "menu") return;
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !menu.current?.contains(target)) setMode(null);
    };
    document.addEventListener("pointerdown", outside);
    menu.current?.querySelector(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
    return () => document.removeEventListener("pointerdown", outside);
  }, [mode, active]);

  function step(from: number, delta: number) {
    for (let index = from + delta; index >= 0 && index < choices.length; index += delta)
      if (!choices[index].disabled) return index;
    return from;
  }
  function nextOption(key: string, index: number) {
    if (key === "ArrowDown") return step(index, 1);
    if (key === "ArrowUp") return step(index, -1);
    if (key === "Home") return step(-1, 1);
    if (key === "End") return step(choices.length, -1);
    if (key.length !== 1) return null;
    const now = performance.now();
    const letter = key.toLowerCase();
    const prefix = now - typed.current.at < 700 ? typed.current.text : "";
    const repeated = prefix === letter;
    const text = repeated ? letter : prefix + letter;
    typed.current = { text, at: now };
    for (let n = 0; n < choices.length; n++) {
      const i = (index + n + (repeated || !prefix ? 1 : 0) + choices.length) % choices.length;
      if (!choices[i].disabled && choices[i].label.trimStart().toLowerCase().startsWith(text)) return i;
    }
    return index;
  }
  function keys(event: KeyboardEvent<HTMLSelectElement>) {
    onKeyDown?.(event);
    if (event.defaultPrevented || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const key = event.key;
    if (mode !== "menu") {
      if ([" ", "Enter", "ArrowDown", "ArrowUp", "F4"].includes(key)) { event.preventDefault(); open(); }
      return;
    }
    if (key === "Escape" || key === "Tab") { if (key === "Escape") { event.preventDefault(); event.stopPropagation(); } setMode(null); return; }
    if (key === "Enter" || key === " ") {
      event.preventDefault();
      if (choices[active] && !choices[active].disabled) choose(choices[active].value);
      return;
    }
    const next = nextOption(key, active);
    if (next !== null) { event.preventDefault(); setActive(next); }
  }

  const caption = select.current?.labels?.[0];
  // Вложенный select содержит все варианты, они не должны попадать в заголовок листа.
  const label = props["aria-label"] || (caption && Array.from(caption.childNodes)
    .filter(node => !node.contains(select.current)).map(node => node.textContent).join(" ").trim()) || "Выбор";
  const list = (sheet: boolean) => <ul className={sheet ? "select-list" : "select-menu-list"} role="listbox" id={listId} aria-label={label}>
    {choices.map((item, index) => <li key={item.value} role="option" id={`${listId}-${index}`} data-index={index} aria-selected={item.value === current}
      aria-disabled={item.disabled || undefined} className={cx(index === active && "is-active")}
      tabIndex={sheet ? (index === active ? 0 : -1) : undefined}
      onMouseDown={event => event.preventDefault()} onMouseMove={() => !sheet && !item.disabled && index !== active && setActive(index)}
      onClick={() => !item.disabled && choose(item.value)}
      onKeyDown={event => {
        if (!sheet || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); if (!item.disabled) choose(item.value); return; }
        const next = nextOption(event.key, index);
        if (next === null || next < 0) return;
        event.preventDefault();
        setActive(next);
        document.getElementById(`${listId}-${next}`)?.focus();
      }}>
      <span>{item.label}</span>{item.value === current && <Icon name="check" />}
    </li>)}
  </ul>;

  return <div ref={box} className={cx("select", wrap, mode === "menu" && "is-open")}>
    {face}
    <select ref={select} {...props} className={cx("select-native", face !== undefined && "is-overlay", className)}
      aria-expanded={mode !== null} aria-controls={mode ? listId : undefined}
      aria-activedescendant={mode === "menu" && choices[active] ? `${listId}-${active}` : undefined}
      onChange={event => { sync(); onChange?.(event); }}
      onKeyDown={keys}
      onMouseDown={event => { onMouseDown?.(event); if (event.defaultPrevented) return; event.preventDefault(); select.current?.focus(); mode ? setMode(null) : open(); }}
      onBlur={event => { props.onBlur?.(event); if (mode === "menu") setMode(null); }}>
      {children}
    </select>
    {mode === "menu" && <Floating anchor={box} pop={menu} className="select-menu" matchWidth>{list(false)}</Floating>}
    <Sheet open={mode === "sheet"} onClose={() => setMode(null)} title={label}>{list(true)}</Sheet>
  </div>;
}

/* ---------- календарь ---------- */
const months = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const weekdays = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];
const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const parse = (value: string) => { const [y, m, d] = value.split("-").map(Number); return y && m && d ? new Date(y, m - 1, d) : null; };
const shift = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const addMonths = (date: Date, count: number) => {
  const target = new Date(date.getFullYear(), date.getMonth() + count, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return new Date(target.getFullYear(), target.getMonth(), Math.min(date.getDate(), last));
};

function Calendar({ value, min, max, onPick, onCancel }: { value: string; min?: string; max?: string; onPick: (value: string) => void; onCancel: () => void }) {
  const [focus, setFocus] = useState(() => parse(value) ?? new Date());
  const grid = useRef<HTMLDivElement>(null);
  const today = iso(new Date());
  const allowed = (date: Date) => (!min || iso(date) >= min) && (!max || iso(date) <= max);
  const start = new Date(focus.getFullYear(), focus.getMonth(), 1);
  const lead = (start.getDay() + 6) % 7;
  const days = Array.from({ length: 42 }, (_, index) => shift(start, index - lead));
  const weeks = Array.from({ length: days[35].getMonth() === focus.getMonth() ? 6 : 5 }, (_, row) => days.slice(row * 7, row * 7 + 7));

  useEffect(() => { grid.current?.querySelector<HTMLElement>("[tabindex='0']")?.focus({ preventScroll: true }); }, [focus]);

  function keys(event: KeyboardEvent) {
    const moves: Record<string, () => Date> = {
      ArrowLeft: () => shift(focus, -1), ArrowRight: () => shift(focus, 1), ArrowUp: () => shift(focus, -7), ArrowDown: () => shift(focus, 7),
      PageUp: () => addMonths(focus, event.shiftKey ? -12 : -1), PageDown: () => addMonths(focus, event.shiftKey ? 12 : 1),
      Home: () => shift(focus, -((focus.getDay() + 6) % 7)), End: () => shift(focus, 6 - (focus.getDay() + 6) % 7),
    };
    if (moves[event.key]) { event.preventDefault(); setFocus(moves[event.key]()); }
    else if (event.key === "Enter" || event.key === " ") { event.preventDefault(); if (allowed(focus)) onPick(iso(focus)); }
    else if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onCancel(); }
  }

  return <div className="cal">
    <div className="cal-head">
      <button type="button" className="icon-btn" aria-label="Прошлый месяц" onClick={() => setFocus(addMonths(focus, -1))}><Icon name="chevron-left" /></button>
      <b aria-live="polite">{months[focus.getMonth()]} {focus.getFullYear()}</b>
      <button type="button" className="icon-btn" aria-label="Следующий месяц" onClick={() => setFocus(addMonths(focus, 1))}><Icon name="chevron-right" /></button>
    </div>
    <div ref={grid} className="cal-grid" role="grid" aria-label={`${months[focus.getMonth()]} ${focus.getFullYear()}`} onKeyDown={keys}>
      <div role="row" className="cal-row">{weekdays.map(day => <span role="columnheader" key={day} className="cal-wd">{day}</span>)}</div>
      {weeks.map((week, row) => <div role="row" className="cal-row" key={row}>{week.map(day => {
        const key = iso(day);
        return <span role="gridcell" key={key} aria-selected={key === value}>
          <button type="button" tabIndex={key === iso(focus) ? 0 : -1} disabled={!allowed(day)}
            className={cx("cal-day", day.getMonth() !== focus.getMonth() && "is-out", key === today && "is-today")}
            aria-label={`${day.getDate()} ${genitive[day.getMonth()]} ${day.getFullYear()}`}
            onClick={() => onPick(key)} onFocus={() => key !== iso(focus) && setFocus(day)}>{day.getDate()}</button>
        </span>;
      })}</div>)}
    </div>
    <div className="cal-foot">
      <button type="button" className="btn btn-sm" onClick={() => allowed(new Date()) && onPick(today)} disabled={!allowed(new Date())}>Сегодня</button>
    </div>
  </div>;
}

/** Поле даты: печатать можно как в обычном поле, кнопка открывает свой календарь; на телефоне касание открывает лист. */
const genitive = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];
/** «2026-12-09» → «9 декабря 2026»: дата словом вместо формата ОС («09/12/2026», B-020). */
function dateWords(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return match ? `${Number(match[3])} ${genitive[Number(match[2]) - 1]} ${match[1]}` : undefined;
}

export function DateInput({ className, onMouseDown, onInput, caption: ownCaption, ...props }: InputHTMLAttributes<HTMLInputElement> & { caption?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState(String(props.value ?? props.defaultValue ?? ""));
  useEffect(() => { if (props.value !== undefined) setTyped(String(props.value)); }, [props.value]);
  const caption = ownCaption ?? dateWords(typed);
  // Пустое поле браузер подписывает по-своему («dd/mm/yyyy») — показываем свою подсказку по-русски.
  const [empty, setEmpty] = useState(!(props.value ?? props.defaultValue));
  useEffect(() => { if (props.value !== undefined) setEmpty(!props.value); }, [props.value]);
  const box = useRef<HTMLDivElement>(null);
  const popup = useRef<HTMLElement | null>(null);
  const [mode, setMode] = useState<"pop" | "sheet" | null>(null);
  const open = () => { if (!props.disabled && !props.readOnly) setMode(touchLike() ? "sheet" : "pop"); };
  const pick = (value: string) => {
    if (input.current) setNative(input.current, value);
    setMode(null);
    input.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (mode !== "pop") return;
    const outside = (event: Event) => {
      const target = event.target as Node;
      if (!box.current?.contains(target) && !popup.current?.contains(target)) setMode(null);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [mode]);
  const calendar = mode && <Calendar value={input.current?.value ?? ""} min={props.min as string | undefined} max={props.max as string | undefined}
    onPick={pick} onCancel={() => { setMode(null); input.current?.focus(); }} />;
  // Календарь у поля: фокус сразу на выбранный день, Esc закрывает только календарь, а не лист вокруг (G-005).
  useEffect(() => {
    if (mode !== "pop") return;
    const frame = requestAnimationFrame(() => popup.current?.querySelector<HTMLElement>("[role='gridcell'] [tabindex='0']")?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(frame);
  }, [mode]);
  return <div ref={box} className="date-field" data-empty={empty ? "" : undefined} data-caption={caption && !empty ? "" : undefined}
    onKeyDown={event => { if (event.key === "Escape" && mode) { event.preventDefault(); event.stopPropagation(); setMode(null); input.current?.focus(); } }}>
    <input ref={input} type="date" {...props} className={className}
      onInput={event => { onInput?.(event); setEmpty(!event.currentTarget.value); setTyped(event.currentTarget.value); }}
      onMouseDown={event => { onMouseDown?.(event); if (!event.defaultPrevented && touchLike()) { event.preventDefault(); open(); } }}
      onKeyDown={event => { if (event.key === "ArrowDown" && event.altKey) { event.preventDefault(); open(); } }} />
    {caption && !empty && <span className="date-caption" aria-hidden="true">{caption}</span>}
    {empty && <span className="date-ph" aria-hidden="true">дд.мм.гггг</span>}
    <button type="button" className="date-btn" aria-label="Открыть календарь" onClick={() => mode ? setMode(null) : open()} disabled={props.disabled}>
      <Icon name="today" />
    </button>
    {mode === "pop" && <Floating anchor={box} pop={popup} className="cal-pop" role="dialog" label="Календарь">{calendar}</Floating>}
    <Sheet open={mode === "sheet"} onClose={() => setMode(null)} title={input.current?.labels?.[0]?.textContent || "Дата"}>{mode === "sheet" && calendar}</Sheet>
  </div>;
}
