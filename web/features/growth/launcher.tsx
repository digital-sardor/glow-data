"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { SearchShortcut } from "../../components/ui/search-shortcut";
import { Icon } from "../../components/ui";
import { useCan } from "../tier/client";
import "./growth.css";

const SearchDialog = dynamic(() => import("./search-dialog"));
const openEvent = "glow:growth-search";
const pendingId = "cabinet-search-wait";

export function GrowthSearchButton() {
  const enabled = useCan("growthStart");
  if (!enabled) return null;
  return <button type="button" className="icon-btn growth-search-trigger" aria-label="Поиск по кабинету"
    aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K"
    popoverTarget={pendingId}
    onClick={event => {
      if (!window.dispatchEvent(new Event(openEvent, { cancelable: true }))) event.preventDefault();
    }}><Icon name="search" /><span className="search-caption" aria-hidden="true">Поиск <SearchShortcut /></span></button>;
}

export function GrowthTools() {
  const enabled = useCan("growthStart");
  const [keyboard, setKeyboard] = useState<boolean | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const show = (event?: Event) => {
      event?.preventDefault();
      if (document.querySelector('[aria-modal="true"]')) return;
      setKeyboard(false);
    };
    const shortcut = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && (event.key.toLowerCase() === "k" || event.code === "KeyK") && !event.altKey && !event.shiftKey &&
        !event.isComposing && !document.querySelector('[aria-modal="true"]')) {
        event.preventDefault();
        setKeyboard(true);
      }
    };
    // Если поиск нажат до подключения слушателя, кнопку обслужил сам браузер.
    const pending = document.getElementById(pendingId);
    if (pending?.hidePopover && pending.matches(":popover-open")) {
      pending.hidePopover();
      show();
    }
    window.addEventListener(openEvent, show);
    window.addEventListener("keydown", shortcut);
    return () => {
      window.removeEventListener(openEvent, show);
      window.removeEventListener("keydown", shortcut);
    };
  }, [enabled]);

  if (!enabled) return null;
  return <>
    <span id={pendingId} popover="auto" className="dialog-wait" role="status">Открываем поиск…</span>
    {keyboard !== null && <SearchDialog keyboard={keyboard} onClose={() => setKeyboard(null)} />}
  </>;
}
