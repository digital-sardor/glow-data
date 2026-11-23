"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Sheet } from "./pickers";

/** Лист по якорю: ссылка «#new-client» открывает форму листом снизу (на ноутбуке — окном по центру),
    а не уводит вниз страницы (замечание оркестратора, P2). Закрытие убирает якорь из адреса. */
export function HashSheet({ hash, title, children }: { hash: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const sync = useCallback(() => setOpen(window.location.hash === hash), [hash]);
  useEffect(() => {
    sync();
    // Ссылка Next на якорь той же страницы меняет адрес без события hashchange — ловим само нажатие.
    const click = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (link && link.hash === hash && link.pathname === window.location.pathname) { event.preventDefault(); history.replaceState(null, "", hash); setOpen(true); }
    };
    window.addEventListener("hashchange", sync);
    document.addEventListener("click", click);
    return () => { window.removeEventListener("hashchange", sync); document.removeEventListener("click", click); };
  }, [sync, hash]);
  const close = useCallback(() => {
    setOpen(false);
    if (window.location.hash === hash) history.replaceState(null, "", window.location.pathname + window.location.search);
  }, [hash]);
  return <Sheet open={open} onClose={close} title={title}>{open && children}</Sheet>;
}
