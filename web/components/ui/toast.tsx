"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { startTransition, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from ".";
import { Toaster as Sonner, toast as sonner } from "sonner";
import { setAppointmentStatus } from "../../app/cabinet/actions";

type Feedback = "booking" | "visit";

export function SuccessMark() {
  return <svg className="feedback-mark" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" pathLength="1" />
  </svg>;
}

/* Короткое подтверждение после действия (находка U, раздел 5): «Записано», «Платёж сохранён», «Приём завершён», «Фото сохранено».
   Сохраняем подтверждение только после ответа сервера, привязываем к адресу результата. */
const KEY = "glow-toast";
const EVENT = "glow-toast";
const FEEDBACK_EVENT = "glow-feedback";

export function toast(text: string) { window.dispatchEvent(new CustomEvent(EVENT, { detail: text })); }
export function confirmRedirect(digest: string, text: string, feedback?: Feedback) {
  if (!digest.startsWith("NEXT_REDIRECT;")) return;
  try {
    // Внутри адреса тоже бывает «;». Последние поля Next — код ответа и разделитель.
    const target = new URL(digest.split(";").slice(2, -2).join(";"), location.origin);
    if (target.origin !== location.origin || !/^\/cabinet(?:\/|$)/.test(target.pathname)) return;
    if (feedback === "booking" && !target.searchParams.has("booked")) return;
    const path = target.pathname + target.search;
    sessionStorage.setItem(KEY, JSON.stringify({ text, feedback, path, at: Date.now() }));
    // При изменении одного лишь якоря Toaster не перемонтируется.
    if (location.pathname + location.search === path) settleToast();
  } catch { /* закрытый режим или неподдерживаемый формат перехода */ }
}
export function settleToast() {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!raw) return;
    const { text, at, feedback, path } = JSON.parse(raw) as { text: string; at: number; feedback?: Feedback; path: string };
    if (path !== location.pathname + location.search || Date.now() - at >= 20_000) return;
    showFeedback(text, feedback);
  } catch { /* закрытый режим */ }
}

export function showFeedback(text: string, feedback?: Feedback) {
  if (!feedback) { toast(text); return; }
  if (feedback === "visit" && /Android/i.test(navigator.userAgent)) {
    try { navigator.vibrate?.(25); } catch { /* вибрация может быть отключена устройством */ }
  }
  const path = new URL(window.location.href);
  const booked = feedback === "booking" && path.pathname === "/cabinet" ? path.searchParams.get("booked") : null;
  window.dispatchEvent(new Event(FEEDBACK_EVENT));
  sonner(text, {
    id: booked ? "booking-confirmed" : feedback === "visit" ? "visit-confirmed" : undefined,
    icon: <SuccessMark />,
    className: "glow-feedback",
    duration: booked ? 6000 : 3500,
    action: booked && /^[a-f0-9-]{36}$/.test(booked) ? {
      label: "Отменить",
      onClick: () => startTransition(async () => {
        const result = await setAppointmentStatus(booked, 0, "cancelled", { error: "" }, new FormData());
        if (result.error) sonner.error(result.error);
      }),
    } : undefined,
  });
}

/* Место сообщения (D-043): над нижней панелью и над всем, что закреплено внизу экрана (кнопка «Записать клиента»,
   кнопки формы, чек), с отступом 12 px — сообщение не садится на кнопку и сумму. */
const BOTTOM_BARS = ".nav, .dock, .form-actions-dock, .pp-foot, .sheet-foot, [data-toast-above]";
function liftAbove() {
  const height = window.innerHeight;
  let top = height;
  for (const element of document.querySelectorAll<HTMLElement>(BOTTOM_BARS)) {
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    if (!box.width || !box.height || style.visibility === "hidden" || !["fixed", "sticky"].includes(style.position)) continue;
    // Только закреплённое в нижней части видимой области (боковая панель ноутбука сюда не попадает).
    if (box.top < height * 0.45 || box.top >= height) continue;
    top = Math.min(top, box.top);
  }
  return Math.max(16, height - top + 12);
}

export function Toaster() {
  const [item, setItem] = useState<{ text: string; id: number } | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  const [offset, setOffset] = useState(80);
  useLayoutEffect(() => { if (item && zone.current) zone.current.style.bottom = `${liftAbove()}px`; }, [item]);
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    const show = (event: Event) => setItem({ text: (event as CustomEvent<string>).detail, id: Date.now() });
    const position = () => setOffset(liftAbove());
    window.addEventListener(EVENT, show);
    window.addEventListener(FEEDBACK_EVENT, position);
    return () => {
      window.removeEventListener(EVENT, show);
      window.removeEventListener(FEEDBACK_EVENT, position);
    };
  }, []);
  // Переход на другой экран после успешной отправки.
  useEffect(() => {
    // Отмена относится к конкретной записи. Не перекрываем ею следующую
    // задачу при возврате с будущей даты или открытии другого клиента.
    if (pathname !== "/cabinet" || !search.get("booked")) sonner.dismiss("booking-confirmed");
    sonner.dismiss("visit-confirmed");
    settleToast();
  }, [pathname, search]);
  useEffect(() => {
    if (!item) return;
    const timer = window.setTimeout(() => setItem(null), 3200);
    const dismiss = () => setItem(null);
    window.addEventListener("pointerdown", dismiss, { passive:true });
    window.addEventListener("touchmove", dismiss, { passive:true });
    window.addEventListener("wheel", dismiss, { passive:true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("touchmove", dismiss);
      window.removeEventListener("wheel", dismiss);
    };
  }, [item]);
  return <><Sonner position="bottom-center" offset={{ bottom: offset }}
    mobileOffset={{ bottom: `max(${offset}px, calc(92px + env(safe-area-inset-bottom)))` }} closeButton={false} />
    <div className="toast-zone" ref={zone} aria-live="polite" role="status">
    {item && <div className="toast" key={item.id}><Icon name="success" />{item.text}</div>}
  </div></>;
}
