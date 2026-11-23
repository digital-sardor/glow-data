"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from ".";

/* Короткое подтверждение после действия (находка U, раздел 5): «Записано», «Платёж сохранён», «Приём завершён», «Фото сохранено».
   Форма кладёт текст в sessionStorage при отправке; показываем его, когда действие прошло (форма без ошибки или переход). */
const KEY = "glow-toast";
const EVENT = "glow-toast";

export function toast(text: string) { window.dispatchEvent(new CustomEvent(EVENT, { detail: text })); }
export function expectToast(text: string) { try { sessionStorage.setItem(KEY, JSON.stringify({ text, at: Date.now() })); } catch { /* закрытый режим */ } }
export function dropToast() { try { sessionStorage.removeItem(KEY); } catch { /* закрытый режим */ } }
export function settleToast() {
  try {
    const raw = sessionStorage.getItem(KEY);
    sessionStorage.removeItem(KEY);
    if (!raw) return;
    const { text, at } = JSON.parse(raw) as { text: string; at: number };
    if (Date.now() - at < 20_000) toast(text);
  } catch { /* закрытый режим */ }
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
  useLayoutEffect(() => { if (item && zone.current) zone.current.style.bottom = `${liftAbove()}px`; }, [item]);
  const pathname = usePathname();
  const search = useSearchParams();
  useEffect(() => {
    const show = (event: Event) => setItem({ text: (event as CustomEvent<string>).detail, id: Date.now() });
    window.addEventListener(EVENT, show);
    return () => window.removeEventListener(EVENT, show);
  }, []);
  // Переход на другой экран после успешной отправки.
  useEffect(() => { settleToast(); }, [pathname, search]);
  useEffect(() => {
    if (!item) return;
    const timer = window.setTimeout(() => setItem(null), 3200);
    return () => window.clearTimeout(timer);
  }, [item]);
  return <div className="toast-zone" ref={zone} aria-live="polite" role="status">
    {item && <div className="toast" key={item.id}><Icon name="success" />{item.text}</div>}
  </div>;
}
