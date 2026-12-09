"use client";

import { Icon } from "./index";
import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type TabSpec = { id: string; label: string; count?: number; /** Ссылки вида #plans, #payment открывают эту вкладку. */ anchors?: string[] };

/* Вкладки (ui-kit-spec «Вкладки»): подчёркивание 2 px переезжает, стрелки ←/→, Home/End.
   Вкладка открывается и по ссылке с якорем: «План клиента» → #plans, «Принять оплату долга» → #payment. */
/* footer — общее содержимое после всех панелей (инструменты клиента и т. п.). На вкладке collapseFooterOn оно
   сворачивается в «Дополнительно», чтобы эта вкладка начиналась и заканчивалась своим делом; на остальных — открыто. */
export function Tabs({ tabs, children, label, footer, collapseFooterOn, footerLabel = "Дополнительно" }: {
  tabs: TabSpec[]; children: ReactNode; label: string; footer?: ReactNode; collapseFooterOn?: string; footerLabel?: string;
}) {
  const [active, setActive] = useState(tabs[0].id);
  const list = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDetailsElement>(null);
  const panels = Children.toArray(children);

  const fromHash = useCallback(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    const tab = tabs.find(item => item.id === hash || item.anchors?.includes(hash));
    if (!tab) {
      // Якорь в свёрнутом подвале: раскрываем «Дополнительно» и прокручиваем к нему.
      const target = document.getElementById(hash);
      if (target && foot.current?.contains(target)) { foot.current.open = true; requestAnimationFrame(() => target.scrollIntoView({ block: "start" })); }
      return;
    }
    setActive(tab.id);
    // Якорь внутри скрытой вкладки браузер не прокручивает сам: делаем это после показа.
    requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView({ block: "start" }));
  }, [tabs]);

  useEffect(() => {
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [fromHash]);

  useLayoutEffect(() => {
    const button = list.current?.querySelector<HTMLElement>(`[aria-selected="true"]`);
    if (!button || !list.current) return;
    list.current.style.setProperty("--x", `${button.offsetLeft}px`);
    list.current.style.setProperty("--w", `${button.offsetWidth}px`);
    list.current.style.setProperty("--ws", String(button.offsetWidth));
    const { offsetLeft, offsetWidth } = button;
    const { scrollLeft, clientWidth } = list.current;
    if (offsetLeft < scrollLeft) list.current.scrollLeft = offsetLeft;
    else if (offsetLeft + offsetWidth > scrollLeft + clientWidth) {
      list.current.scrollLeft = offsetLeft + offsetWidth - clientWidth;
    }
  }, [active]);

  function keys(event: KeyboardEvent) {
    const index = tabs.findIndex(item => item.id === active);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    setActive(tab.id);
    list.current?.querySelector<HTMLElement>(`#tab-${tab.id}`)?.focus();
  }

  return <div className="tabs-block">
    <div ref={list} className="tabs" role="tablist" aria-label={label} onKeyDown={keys}>
      {tabs.map(tab => <button key={tab.id} type="button" role="tab" id={`tab-${tab.id}`} aria-controls={`panel-${tab.id}`}
        aria-selected={tab.id === active} tabIndex={tab.id === active ? 0 : -1} onClick={() => setActive(tab.id)}>
        {tab.label}{tab.count ? <span className="count" aria-hidden="true">{tab.count}</span> : null}
      </button>)}
    </div>
    {tabs.map((tab, index) => <div key={tab.id} role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`}
      hidden={tab.id !== active} className="tab-panel">{panels[index]}</div>)}
    {footer ? active === collapseFooterOn
      ? <details ref={foot} className="disclosure tabs-footer">
          <summary><span>{footerLabel}</span><Icon name="chevron-down" className="chev" /></summary>
          <div className="disclosure-body">{footer}</div>
        </details>
      : <div className="tabs-footer">{footer}</div> : null}
  </div>;
}
