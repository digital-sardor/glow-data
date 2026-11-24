"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { Icon } from "../../components/ui";
import { useCan } from "../tier/client";
import "./growth.css";

const SearchDialog = dynamic(() => import("./search-dialog"));
const openEvent = "glow:growth-search";

export function GrowthSearchButton() {
  const enabled = useCan("growthStart");
  if (!enabled) return null;
  return <button type="button" className="icon-btn growth-search-trigger" aria-label="Поиск по кабинету"
    aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K"
    onClick={() => window.dispatchEvent(new Event(openEvent))}><Icon name="search" /></button>;
}

export function GrowthTools() {
  const enabled = useCan("growthStart");
  const [keyboard, setKeyboard] = useState<boolean | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const show = () => {
      if (document.querySelector('[aria-modal="true"]')) return;
      setKeyboard(false);
    };
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !event.altKey && !event.shiftKey &&
        !event.isComposing && !document.querySelector('[aria-modal="true"]')) {
        event.preventDefault();
        setKeyboard(true);
      }
    };
    window.addEventListener(openEvent, show);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener(openEvent, show);
      window.removeEventListener("keydown", shortcut);
    };
  }, [enabled]);

  return enabled && keyboard !== null ? <SearchDialog keyboard={keyboard} onClose={() => setKeyboard(null)} /> : null;
}
