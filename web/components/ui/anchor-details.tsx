"use client";

import { useEffect, useRef, type ReactNode } from "react";

export function AnchorDetails({ id, className, open, children }: {
  id?: string; className: string; open?: boolean; children: ReactNode;
}) {
  const panel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function openByLink() {
      const hash = window.location.hash.slice(1);
      const target = hash ? document.getElementById(hash) : null;
      const current = panel.current;
      if (!current || !target || !current.contains(target)) return;
      // Wait until this disclosure itself has hydrated before changing its native state.
      current.open = true;
      for (let parent = target.closest("details"); parent && parent !== current;
        parent = parent.parentElement?.closest("details") ?? null) parent.open = true;
      requestAnimationFrame(() => target.scrollIntoView({ block: "start" }));
    }
    openByLink();
    function clicked(event: MouseEvent) {
      if(!id || !(event.target instanceof Element))return;
      const link=event.target.closest("a");
      if(link?.getAttribute("href")!=="#"+id || !panel.current)return;
      panel.current.open=true;
      requestAnimationFrame(()=>panel.current?.scrollIntoView({block:"start"}));
    }
    document.addEventListener("click",clicked);
    window.addEventListener("hashchange", openByLink);
    return () => {
      window.removeEventListener("hashchange",openByLink);
      document.removeEventListener("click",clicked);
    };
  }, [id, open]);
  // Fragment navigation can open native details before React runs. The browser owns this state.
  return <details className={className} id={id} open={open} ref={panel} suppressHydrationWarning>{children}</details>;
}
