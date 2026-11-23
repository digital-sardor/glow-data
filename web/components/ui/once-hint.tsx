"use client";

import { useEffect, useState } from "react";
import { Icon } from ".";

/* Подсказка по месту (D-032, U раздел 3.4): видна при первом показе и до «Понятно», потом не возвращается.
   Значок «?» у термина остаётся — объяснение всегда можно открыть снова. */
export function OnceHint({ id, children }: { id: string; children: React.ReactNode }) {
  const key = `glow-hint:${id}`;
  const [show, setShow] = useState(false);
  useEffect(() => {
    try {
      if (localStorage.getItem(key)) return;
      localStorage.setItem(key, "1");
      setShow(true);
    } catch { /* закрытый режим — без подсказок */ }
  }, [key]);
  if (!show) return null;
  return <p className="once-hint" role="note">
    <Icon name="info" /><span>{children}</span>
    <button type="button" className="link-btn" onClick={() => setShow(false)}>Понятно</button>
  </p>;
}
