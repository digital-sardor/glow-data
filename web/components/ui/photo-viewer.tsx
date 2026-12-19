"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from "react";
import { Icon } from ".";
import "./photo-viewer.css";

/* Полноэкранный просмотр фото (D-043, находка T2-23). Фото клиента по порядку визитов: щипок и двойное касание —
   увеличение, смахивание вбок — соседнее фото, вниз — закрыть. На ноутбуке: стрелки ← →, колесо — увеличение,
   двойной щелчок, Esc — закрыть. Снимок, как и раньше, отдаёт сервер после проверки кабинета по короткой ссылке. */
export type ViewerPhoto = { id: string; query?: string; caption: string; alt: string };

const MAX = 4;
const src = (id: string) => `/api/records/photos/${id}`;
type View = { scale: number; x: number; y: number };
const FIT: View = { scale: 1, x: 0, y: 0 };

export function PhotoViewer({ photos, start, back }: { photos: ViewerPhoto[]; start: number; back: string }) {
  const router = useRouter();
  const [index, setIndex] = useState(start);
  const [view, setView] = useState<View>(FIT);
  const [drag, setDrag] = useState<{ x: number; y: number } | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ kind: "swipe" | "pan" | "pinch"; x: number; y: number; view: View; dist: number; cx: number; cy: number } | null>(null);
  const lastTap = useRef(0);
  const root = useRef<HTMLDivElement>(null);
  // Фокус — на самом окне: Esc и стрелки работают сразу, без кольца на крестике.
  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);
  const photo = photos[index];

  const close = useCallback(() => router.replace(back), [router, back]);
  const go = useCallback((step: -1 | 1) => {
    setIndex(current => {
      const next = current + step;
      if (next < 0 || next >= photos.length) return current;
      setView(FIT);
      return next;
    });
  }, [photos.length]);

  // Адрес следует за листанием: обновление страницы и «Назад» в браузере открывают то же фото.
  useEffect(() => { window.history.replaceState(window.history.state, "", `/cabinet/photos/${photo.id}?back=${encodeURIComponent(back)}`); }, [photo.id, back]);
  // Соседние кадры живут только в открытом просмотрщике. При перелистывании
  // React сохраняет загруженный элемент, даже когда сервер запрещает HTTP-кэш.
  const [loaded, setLoaded] = useState<Set<string>>(() => new Set());
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const [retry, setRetry] = useState<Record<string,number>>({});
  const [nearby, setNearby] = useState(false);
  useEffect(() => {
    const link = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    setNearby(!link?.saveData && !["slow-2g","2g"].includes(link?.effectiveType ?? ""));
  }, []);
  const radius = nearby && loaded.size > 0 ? 1 : 0;
  // При прямом открытии SSR-снимок может загрузиться до подключения React.
  useEffect(() => {
    const image = stage.current?.querySelector<HTMLImageElement>("img:not([aria-hidden])");
    if (!image?.complete || loaded.has(photo.id) || failed.has(photo.id)) return;
    const record = image.naturalWidth ? setLoaded : setFailed;
    record(prev => new Set(prev).add(photo.id));
  }, [photo.id, loaded, failed, retry]);

  // Страница под просмотром не прокручивается.
  useEffect(() => { const html = document.documentElement; const before = html.style.overflow; html.style.overflow = "hidden"; return () => { html.style.overflow = before; }; }, []);

  useEffect(() => {
    const keys = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return;
      if (event.key === "Escape") { event.preventDefault(); close(); }
      else if (event.key === "ArrowLeft") { event.preventDefault(); go(-1); }
      else if (event.key === "ArrowRight") { event.preventDefault(); go(1); }
      else if (event.key === "+" || event.key === "=") setView(v => zoomAt(v, 1.5, 0, 0));
      else if (event.key === "-") setView(v => zoomAt(v, 1 / 1.5, 0, 0));
      else if (event.key === "0") setView(FIT);
    };
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, [close, go]);

  /** Точка относительно центра сцены: увеличение идёт вокруг пальца или курсора, а не вокруг середины. */
  const local = (x: number, y: number) => {
    const box = stage.current!.getBoundingClientRect();
    return { x: x - box.left - box.width / 2, y: y - box.top - box.height / 2 };
  };

  function down(event: ReactPointerEvent) {
    if ((event.target as HTMLElement).closest("button")) return;
    stage.current?.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const list = [...pointers.current.values()];
    if (list.length === 2) {
      const [a, b] = list, mid = local((a.x + b.x) / 2, (a.y + b.y) / 2);
      gesture.current = { kind: "pinch", x: 0, y: 0, view, dist: Math.hypot(a.x - b.x, a.y - b.y), cx: mid.x, cy: mid.y };
      setDrag(null);
      return;
    }
    gesture.current = { kind: view.scale > 1.01 ? "pan" : "swipe", x: event.clientX, y: event.clientY, view, dist: 0, cx: 0, cy: 0 };
  }

  function move(event: ReactPointerEvent) {
    if (!pointers.current.has(event.pointerId)) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pinch") {
      const [a, b] = [...pointers.current.values()];
      if (!a || !b) return;
      const ratio = Math.hypot(a.x - b.x, a.y - b.y) / (g.dist || 1);
      setView(clamp(zoomAt(g.view, ratio, g.cx, g.cy, true), stage.current));
      return;
    }
    const dx = event.clientX - g.x, dy = event.clientY - g.y;
    if (g.kind === "pan") setView(clamp({ ...g.view, x: g.view.x + dx, y: g.view.y + dy }, stage.current));
    else setDrag({ x: dx, y: dy });
  }

  function up(event: ReactPointerEvent) {
    pointers.current.delete(event.pointerId);
    if (event.type === "pointercancel") {
      gesture.current = null;
      setDrag(null);
      return;
    }
    const g = gesture.current;
    if (pointers.current.size > 0) {
      // Из щипка остался один палец — дальше он двигает увеличенный снимок.
      const [rest] = [...pointers.current.values()];
      gesture.current = { kind: "pan", x: rest.x, y: rest.y, view, dist: 0, cx: 0, cy: 0 };
      return;
    }
    gesture.current = null;
    if (g?.kind === "pinch" && view.scale < 1.05) setView(FIT);
    // На увеличенном снимке касание без сдвига — тоже «тап»: двойное возвращает весь снимок (G-006).
    if (g?.kind === "pan" && Math.abs(event.clientX - g.x) < 8 && Math.abs(event.clientY - g.y) < 8) tap(event.clientX, event.clientY);
    if (g?.kind === "swipe") {
      const dx = event.clientX - g.x, dy = event.clientY - g.y;
      setDrag(null);
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) { tap(event.clientX, event.clientY); return; }
      if (dy > 90 && dy > Math.abs(dx)) close();
      else if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) go(dx < 0 ? 1 : -1);
    }
  }

  function tap(x: number, y: number) {
    const now = Date.now();
    if (now - lastTap.current < 320) {
      lastTap.current = 0;
      const at = local(x, y);
      setView(v => v.scale > 1.01 ? FIT : clamp(zoomAt(v, 2.5, at.x, at.y), stage.current));
    } else lastTap.current = now;
  }

  function wheel(event: ReactWheelEvent) {
    const at = local(event.clientX, event.clientY);
    // Колесо мыши и щипок на тачпаде (ctrl + колесо) — увеличение вокруг курсора.
    const factor = Math.exp(-event.deltaY * (event.ctrlKey ? 0.01 : 0.0025));
    setView(v => { const next = clamp(zoomAt(v, factor, at.x, at.y), stage.current); return next.scale < 1.02 ? FIT : next; });
  }

  // Колесо слушаем без «passive», чтобы страница не увеличивалась вместе со снимком.
  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const stop = (event: WheelEvent) => event.preventDefault();
    node.addEventListener("wheel", stop, { passive: false });
    return () => node.removeEventListener("wheel", stop);
  }, []);

  const zoomed = view.scale > 1.01;
  const fade = drag && drag.y > 0 && Math.abs(drag.y) > Math.abs(drag.x) ? Math.max(0.35, 1 - drag.y / 400) : 1;
  const shift = drag ? (Math.abs(drag.y) > Math.abs(drag.x) ? `translate3d(0, ${Math.max(0, drag.y)}px, 0)` : `translate3d(${drag.x}px, 0, 0)`) : "none";

  return <div className="pv" ref={root} tabIndex={-1} role="dialog" aria-modal="true" aria-label={`Фото: ${photo.caption}`} style={{ "--pv-fade": fade } as React.CSSProperties}>
    <header className="pv-bar">
      <p className="pv-caption" aria-live="polite"><b>{photo.caption}</b>{photos.length > 1 && <small>{index + 1} из {photos.length}</small>}</p>
      <div className="pv-tools">
        {zoomed && <button type="button" className="pv-btn pv-close" onClick={() => setView(FIT)} aria-label="Показать весь снимок" title="Весь снимок"><Icon name="zoom" /></button>}
        <button type="button" className="pv-btn pv-close" onClick={close} aria-label="Закрыть просмотр"><Icon name="close" /></button>
      </div>
    </header>
    <div className="pv-stage" ref={stage} data-zoomed={zoomed ? "" : undefined} data-dragging={drag || gesture.current ? "" : undefined}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
      <div className="pv-slide" style={{ transform: shift }}>
        {photos.slice(Math.max(0,index-radius),index+radius+1).map(item => {
          const current = item.id === photo.id;
          return <img key={item.id + "-" + (retry[item.id] ?? 0)} src={src(item.id)+(item.query && !retry[item.id] ? "?"+item.query : "")}
            alt={current ? item.alt : ""} aria-hidden={!current || undefined}
            draggable={false} decoding="async" fetchPriority={current ? "high" : "low"}
            onLoad={() => setLoaded(prev => new Set(prev).add(item.id))}
            onError={() => setFailed(prev => new Set(prev).add(item.id))}
            style={{ display: current && !failed.has(item.id) ? undefined : "none",
              transform: current ? `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})` : undefined }} />;
        })}
        {failed.has(photo.id) ? <div className="pv-error" role="alert" onPointerDown={event => event.stopPropagation()}>
          <span>Снимок не загрузился.</span>
          <button type="button" className="btn" onClick={() => {
            setFailed(prev => { const next = new Set(prev); next.delete(photo.id); return next; });
            setRetry(prev => ({...prev,[photo.id]:(prev[photo.id] ?? 0)+1}));
          }}>Повторить</button>
        </div> : !loaded.has(photo.id) && <span className="spinner pv-loading" role="status" aria-label="Загружаем снимок" />}
      </div>
      {index > 0 && <button type="button" className="pv-nav pv-prev" onClick={() => go(-1)} aria-label="Предыдущее фото"><Icon name="chevron-left" /></button>}
      {index < photos.length - 1 && <button type="button" className="pv-nav pv-next" onClick={() => go(1)} aria-label="Следующее фото"><Icon name="chevron-right" /></button>}
    </div>
    <p className="pv-hint pv-touch">{zoomed
      ? <><span>Двигайте снимок пальцем</span><span>Двойное касание — весь снимок</span></>
      : <><span>Щипок или двойное касание — увеличить</span><span>Смахните вниз — закрыть</span></>}</p>
    <p className="pv-hint pv-mouse">{zoomed
      ? <><span>Тяните снимок мышью · двойной щелчок или «0» — весь снимок</span></>
      : <><span>Колесо или двойной щелчок — увеличить · ← → — листать · Esc — закрыть</span></>}</p>
  </div>;
}

function zoomAt(view: View, factor: number, cx: number, cy: number, fromStart = false): View {
  const scale = Math.min(MAX, Math.max(fromStart ? 0.8 : 1, view.scale * factor));
  const ratio = scale / view.scale;
  // Точка под пальцем остаётся на месте: сдвиг растёт вместе с увеличением.
  return { scale, x: cx - (cx - view.x) * ratio, y: cy - (cy - view.y) * ratio };
}

/** Увеличенный снимок не уезжает за край целиком: сдвиг не больше половины прироста размера. */
function clamp(view: View, stage: HTMLDivElement | null): View {
  if (!stage || view.scale <= 1) return { ...view, x: view.scale < 1 ? view.x : 0, y: view.scale < 1 ? view.y : 0 };
  const box = stage.getBoundingClientRect();
  const limitX = (box.width * (view.scale - 1)) / 2, limitY = (box.height * (view.scale - 1)) / 2;
  return { scale: view.scale, x: Math.max(-limitX, Math.min(limitX, view.x)), y: Math.max(-limitY, Math.min(limitY, view.y)) };
}
