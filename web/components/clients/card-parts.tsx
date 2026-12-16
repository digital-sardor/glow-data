"use client";

import "./clients.css";
import { Children, isValidElement, startTransition, useActionState, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { PhotoPreview } from "../ui/photo-preview";
import type { Photo } from "../../lib/photo-metadata";
import { Icon, type IconName } from "../ui";
import { dateShort, dateText } from "../../lib/dates";
import type { FormState } from "../../lib/practice";

/* ---------- шторка «до и после» ---------- */
export type PhotoPair = { day: string; service: string | null; before: Pick<Photo, "id" | "angle" | "thumbHash">; after: Pick<Photo, "id" | "angle" | "thumbHash"> };

export function BeforeAfter({ pairs }: { pairs: PhotoPair[] }) {
  const [index, setIndex] = useState(0);
  const [pos, setPos] = useState(50);
  const [mode, setMode] = useState<"curtain" | "side">("curtain");
  const [retry,setRetry] = useState(0);
  const [failure,setFailure] = useState("");
  const swipe = useRef<{ x:number; y:number; id:number } | null>(null);
  const strip = useRef<HTMLDivElement>(null);
  const selectedIndex = pairs[index] ? index : 0;
  const pair = pairs[selectedIndex];
  if (!pair) return null;
  const pairKey = pair.before.id + pair.after.id + ":" + retry + mode;
  const failed = failure === pairKey;
  const imageProps = { full:true, onError:()=>setFailure(pairKey) };
  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Home") { event.preventDefault(); setPos(0); }
    if (event.key === "End") { event.preventDefault(); setPos(100); }
  }
  return <div className="cl-ba">
    <div className="cl-ba-bar">
      <div className="cl-ba-meta" aria-live="polite">
        <b>{dateText(pair.day)}</b>
        <small>{[pair.service, pair.before.angle].filter(Boolean).join(" · ") || "Ракурс не указан"}</small>
      </div>
      <div className="cl-seg" role="group" aria-label="Как сравнивать">
        <button type="button" aria-pressed={mode === "curtain"} onClick={() => setMode("curtain")}><Icon name="compare" />Шторка</button>
        <button type="button" aria-pressed={mode === "side"} onClick={() => setMode("side")}><Icon name="columns" />Рядом</button>
      </div>
    </div>
    {failed ? <div className="cl-ba-retry" role="status">
      <span>Не удалось загрузить оба снимка. Проверьте связь.</span>
      <button className="btn" type="button" onClick={()=>setRetry(n=>n+1)}>Загрузить снова</button>
    </div> : mode === "curtain" ? <div key={pairKey} className="cl-ba-stage" style={{ "--pos": `${pos}%` } as CSSProperties}>
      <PhotoPreview id={pair.after.id} hash={pair.after.thumbHash} {...imageProps} alt={`После, ${dateText(pair.day)}`} />
      <PhotoPreview className="cl-ba-before" id={pair.before.id} hash={pair.before.thumbHash} {...imageProps} alt={`До, ${dateText(pair.day)}`} />
      <span className="cl-ba-line" aria-hidden="true"><i><Icon name="compare" /></i></span>
      {pos >= 40 && <em className="cl-ba-label cl-ba-l">До · {dateShort(pair.day)}</em>}
      {pos <= 60 && <em className="cl-ba-label cl-ba-r">После · {dateShort(pair.day)}</em>}
      <input className="cl-ba-range" type="range" min={0} max={100} step={1} value={pos} onKeyDown={keys}
        onChange={event => setPos(Number(event.target.value))} aria-label="Шторка: сколько показать фото «до»" aria-valuetext={`До — ${pos}%`} />
    </div> : <div key={pairKey} className="cl-gpair cl-ba-side"
      onPointerDown={event=>{
        const { clientX:x, clientY:y, pointerId:id }=event;
        // Оставляем края экрана для навигации Safari и не перехватываем щипок.
        swipe.current=event.pointerType==="touch" && event.isPrimary && x>24 && x<window.innerWidth-24 ? {x,y,id} : null;
      }}
      onPointerCancel={()=>{swipe.current=null;}}
      onPointerUp={event=>{
        const start=swipe.current;
        swipe.current=null;
        if(!start || start.id!==event.pointerId)return;
        const dx=event.clientX-start.x,dy=event.clientY-start.y;
        if(Math.abs(dx)<48 || Math.abs(dx)<Math.abs(dy)*1.5)return;
        const next=selectedIndex+(dx<0 ? 1 : -1);
        if(!pairs[next])return;
        setIndex(next);
        setPos(50);
        strip.current?.children[next]?.scrollIntoView({block:"nearest",inline:"nearest"});
      }}>
      <span className="cl-gimg"><PhotoPreview id={pair.before.id} hash={pair.before.thumbHash} {...imageProps} alt={`До, ${dateText(pair.day)}`} /><em>До · {dateShort(pair.day)}</em></span>
      <span className="cl-gimg"><PhotoPreview id={pair.after.id} hash={pair.after.thumbHash} {...imageProps} alt={`После, ${dateText(pair.day)}`} /><em>После · {dateShort(pair.day)}</em></span>
    </div>}
    {!failed && mode === "curtain" && <div className="cl-ba-steps" role="group" aria-label="Положение шторки">
      {([100,50,0] as const).map(value=><button type="button" key={value} aria-pressed={pos===value}
        onClick={()=>setPos(value)}>{value===100 ? "Только до" : value===0 ? "Только после" : "Поровну"}</button>)}
    </div>}
    {pairs.length > 1 && <div ref={strip} className="cl-ba-pick" role="group" aria-label="Визит для сравнения">
      {pairs.map((item, i) => <button key={item.day + item.before.id} type="button" className="cl-ba-thumb" aria-pressed={i === selectedIndex}
        onClick={() => { setIndex(i); setPos(50); }} aria-label={`Сравнить ${dateText(item.day)}`}>
        <PhotoPreview id={item.after.id} hash={item.after.thumbHash} alt="" />
        <span>{dateShort(item.day)}</span>
      </button>)}
    </div>}
  </div>;
}

/* ---------- фильтр единой ленты ---------- */
export type TimelineKind = "visit" | "money" | "agreement" | "note" | "photo" | "appointment";
const kindLabels: Record<TimelineKind, { label: string; icon: IconName }> = {
  visit: { label: "Приёмы", icon: "sparkle" },
  appointment: { label: "Записи", icon: "today" },
  money: { label: "Деньги", icon: "cash" },
  agreement: { label: "Договорённости", icon: "agreement" },
  note: { label: "Заметки", icon: "edit" },
  photo: { label: "Фото", icon: "image" },
};

export function TimelineFilter({ counts, children }: { counts: Partial<Record<TimelineKind, number>>; children: ReactNode }) {
  const [show, setShow] = useState<TimelineKind | "all">("all");
  // Лента рисуется, только когда вкладка видна: скрытая вкладка не дублирует тексты «Обзора» и не грузит страницу.
  const [visible, setVisible] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const node = wrap.current;
    if (!node) return;
    const observer = new ResizeObserver(() => { if (node.offsetWidth > 0) { setVisible(true); observer.disconnect(); } });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const total = Object.values(counts).reduce((sum, n) => sum + (n ?? 0), 0);
  if (!visible) return <div className="cl-tl-wrap" ref={wrap} />;
  return <div className="cl-tl-wrap" data-show={show}>
    <div className="cl-segments cl-tl-chips" role="group" aria-label="Что показать в ленте">
      <button type="button" className="chip" aria-pressed={show === "all"} onClick={() => setShow("all")}>Всё <span className="count">{total}</span></button>
      {(Object.keys(kindLabels) as TimelineKind[]).filter(kind => counts[kind]).map(kind => <button key={kind} type="button" className="chip"
        aria-pressed={show === kind} onClick={() => setShow(kind)}><Icon name={kindLabels[kind].icon} />{kindLabels[kind].label} <span className="count">{counts[kind]}</span></button>)}
    </div>
    {children}
  </div>;
}

/* ---------- заметка: закрепить, удалить с подтверждением ---------- */
export function NoteActions({ pinned, pin, remove }: {
  pinned: boolean;
  pin: (state: FormState) => Promise<FormState>;
  remove: (state: FormState) => Promise<FormState>;
}) {
  const [pinState, pinAction, pinning] = useActionState(pin, { error: "" });
  const [removeState, removeAction, removing] = useActionState(remove, { error: "" });
  const [confirm, setConfirm] = useState(false);
  const error = pinState.error || removeState.error;
  return <div className="cl-note-actions">
    <button type="button" className="btn btn-sm btn-ghost" disabled={pinning} aria-busy={pinning || undefined}
      onClick={() => startTransition(() => pinAction())} aria-pressed={pinned}>
      <Icon name="lock" />{pinned ? "Открепить" : "Закрепить"}
    </button>
    {confirm ? <>
      <button type="button" className="btn btn-sm btn-danger" disabled={removing} aria-busy={removing || undefined} onClick={() => startTransition(() => removeAction())}>
        <Icon name="trash" />Да, удалить
      </button>
      <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirm(false)}>Отмена</button>
    </> : <button type="button" className="btn btn-sm btn-ghost" onClick={() => setConfirm(true)} aria-label="Удалить заметку"><Icon name="trash" /></button>}
    {error && <p className="cl-bad" role="alert">{error}</p>}
  </div>;
}

/** Длинный список (внутри <ul>): первые N пунктов и пункт-кнопка «Ещё N». */
export function ShowMore({ children, first = 3, more }: { children: ReactNode; first?: number; more: string }) {
  const [open, setOpen] = useState(false);
  const items = Children.toArray(children).filter(isValidElement);
  const rest = items.length - first;
  return <>
    {open ? items : items.slice(0, first)}
    {rest > 0 && <li className="cl-more-li"><button type="button" className="cl-more" onClick={() => setOpen(!open)} aria-expanded={open}>
      <Icon name={open ? "chevron-up" : "chevron-down"} />{open ? "Свернуть" : `${more} ${rest}`}
    </button></li>}
  </>;
}
