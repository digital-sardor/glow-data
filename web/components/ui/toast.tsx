"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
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

export function Toaster() {
  const [item, setItem] = useState<{ text: string; id: number } | null>(null);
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
  return <div className="toast-zone" aria-live="polite" role="status">
    {item && <div className="toast" key={item.id}><Icon name="success" />{item.text}</div>}
  </div>;
}
