"use client";

import { Icon } from "./index";
import { Children, useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

export type TabSpec = { id: string; label: string; count?: number; /** Ссылки вида #plans, #payment открывают эту вкладку. */ anchors?: string[] };

/* Вкладки (ui-kit-spec «Вкладки»): подчёркивание 2 px переезжает, стрелки ←/→, Home/End.
   Вкладка открывается и по ссылке с якорем: «План клиента» → #plans, «Принять оплату долга» → #payment. */
/* footer — общее содержимое после всех панелей (инструменты клиента и т. п.). На вкладке collapseFooterOn оно
   сворачивается в «Дополнительно», чтобы эта вкладка начиналась и заканчивалась своим делом; на остальных — открыто. */
export function Tabs({ tabs, children, label, deferInactive = false, footer, collapseFooterOn, footerLabel = "Дополнительно" }: {
  deferInactive?: boolean; tabs: TabSpec[]; children: ReactNode; label: string; footer?: ReactNode; collapseFooterOn?: string; footerLabel?: string;
}) {
  const [selected, setActive] = useState(tabs[0].id);
  // Например, при выборе клиента вместо всего кабинета «Планирование» исчезает.
  const active = tabs.some(tab => tab.id === selected) ? selected : tabs[0].id;
  const lastHash = useRef<string | null>(null);
  function select(id: string) {
    setActive(id);
    lastHash.current = id;
    // Смена вкладки не добавляет лишний шаг «Назад» и не прокручивает страницу.
    if (location.hash !== "#" + id) history.replaceState(null, "", "#" + id);
  }
  const list = useRef<HTMLDivElement>(null);
  const foot = useRef<HTMLDetailsElement>(null);
  const panels = Children.toArray(children);

  const fromHash = useCallback(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) { lastHash.current = null; return; }
    const changed = lastHash.current !== hash;
    lastHash.current = hash;
    const tab = tabs.find(item => item.id === hash || item.anchors?.includes(hash));
    if (!tab) {
      // Якорь в свёрнутом подвале: раскрываем «Дополнительно» и прокручиваем к нему.
      const target = document.getElementById(hash);
      if (changed && target && foot.current?.contains(target)) { foot.current.open = true; requestAnimationFrame(() => target.scrollIntoView({ block: "start" })); }
      return;
    }
    setActive(tab.id);
    // Якорь внутри скрытой вкладки браузер не прокручивает сам: делаем это после показа.
    if (changed) requestAnimationFrame(() => {
      if (location.hash === "#" + hash) document.getElementById(hash)?.scrollIntoView({ block: "start" });
    });
  }, [tabs]);

  useEffect(() => {
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [fromHash]);

  useLayoutEffect(() => {
    const bar = list.current;
    if (!bar) return;
    function align() {
      const button = bar?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (!button || !bar || !bar.clientWidth) return;
      const { offsetLeft, offsetWidth } = button;
      bar.style.setProperty("--x", `${offsetLeft}px`);
      bar.style.setProperty("--w", `${offsetWidth}px`);
      bar.style.setProperty("--ws", String(offsetWidth));
      const inset = Math.min(16, Math.max(0, (bar.clientWidth - offsetWidth) / 2));
      if (offsetLeft - inset < bar.scrollLeft) bar.scrollLeft = offsetLeft - inset;
      else if (offsetLeft + offsetWidth + inset > bar.scrollLeft + bar.clientWidth) {
        bar.scrollLeft = offsetLeft + offsetWidth + inset - bar.clientWidth;
      }
    }
    align();
    const observer = new ResizeObserver(align);
    observer.observe(bar);
    bar.querySelectorAll('[role="tab"]').forEach(button => observer.observe(button));
    return () => observer.disconnect();
  }, [active]);

  function keys(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    if (event.key === " ") {
      event.preventDefault();
      (event.target as HTMLElement).closest<HTMLElement>('[role="tab"]')?.click();
      return;
    }
    const index = tabs.findIndex(item => item.id === active);
    const next = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: tabs.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    const tab = tabs[(next + tabs.length) % tabs.length];
    select(tab.id);
    list.current?.querySelector<HTMLElement>(`#tab-${tab.id}`)?.focus();
  }

  return <div className="tabs-block">
    <div ref={list} className="tabs" role="tablist" aria-label={label} onKeyDown={keys}>
      {/* Обычный якорь сохраняет выбор даже до подключения обработчиков. */}
      {tabs.map(tab => <a key={tab.id} href={`#${tab.id}`} role="tab" id={`tab-${tab.id}`} aria-controls={`panel-${tab.id}`}
        aria-selected={tab.id === active} tabIndex={tab.id === active ? 0 : -1} onClick={event => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          select(tab.id);
        }}>
        {tab.label}{tab.count ? <span className="count" aria-hidden="true">{tab.count}</span> : null}
      </a>)}
    </div>
    {tabs.map((tab, index) => <div key={tab.id} role="tabpanel" id={`panel-${tab.id}`} aria-labelledby={`tab-${tab.id}`}
      hidden={tab.id !== active} className="tab-panel">
      {deferInactive ? <VisitedPanel active={tab.id === active}>{panels[index]}</VisitedPanel> : panels[index]}
    </div>)}
    {footer ? active === collapseFooterOn
      ? <details ref={foot} className="disclosure tabs-footer">
          <summary><span>{footerLabel}</span><Icon name="chevron-down" className="chev" /></summary>
          <div className="disclosure-body">{footer}</div>
        </details>
      : <div className="tabs-footer">{footer}</div> : null}
  </div>;
}

// Тяжёлые отчёты монтируем при первом открытии. После сохраняем выбранный вид и прокрутку.
function VisitedPanel({ active, children }: { active: boolean; children: ReactNode }) {
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  return active || visited ? children : null;
}
