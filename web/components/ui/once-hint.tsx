"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import { Icon } from ".";
import { savePref } from "../../app/cabinet/prefs-actions";
import { hintKey } from "../../lib/prefs";

/* Показанные подсказки хранятся в кабинете (D-043), а не в браузере: показанная на телефоне не вернётся на ноутбуке.
   Список приходит из макета кабинета; новая подсказка отмечается сразу при первом показе. */
const Seen = createContext<Set<string> | null>(null);
export function HintsProvider({ seen, children }: { seen: string[]; children: React.ReactNode }) {
  const [set] = useState(() => new Set(seen));
  return <Seen.Provider value={set}>{children}</Seen.Provider>;
}

/* Подсказка по месту (D-032, U раздел 3.4): видна при первом показе и до «Понятно», потом не возвращается.
   Значок «?» у термина остаётся — объяснение всегда можно открыть снова. */
export function OnceHint({ id, children }: { id: string; children: React.ReactNode }) {
  const seen = useContext(Seen);
  const [show, setShow] = useState(() => Boolean(seen && !seen.has(id)));
  const marked = useRef(false);
  useEffect(() => {
    if (!seen || seen.has(id) || marked.current) return;
    marked.current = true;
    seen.add(id);
    void savePref(hintKey(id), "1");
  }, [seen, id]);
  if (!show) return null;
  return <p className="once-hint" role="note">
    <Icon name="info" /><span>{children}</span>
    <button type="button" className="link-btn" onClick={() => setShow(false)}>Понятно</button>
  </p>;
}
