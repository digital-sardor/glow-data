"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import "./analytics.css";

// Оба графика нужны на маршруте отчёта. Не запускаем вторую загрузку JS после клика.
export { Columns, Heat } from "./charts";

/** «График / Таблица» — одна кнопка-переключатель над блоком. Таблица всегда в разметке, чтобы её находили читалка и тесты. */
export function ChartSwitch({ chart, table, label, immediate = false }: { immediate?: boolean; chart: ReactNode; table: ReactNode; label: string }) {
  const [view, setView] = useState<"chart" | "table">("chart");
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(immediate);
  useEffect(() => {
    if (immediate) return;
    if (!ref.current || !("IntersectionObserver" in window)) { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { setVisible(true); observer.disconnect(); }
    }, { rootMargin: "240px" });
    // У переключателя верхнего уровня на широком экране нет собственного блока.
    const parent = ref.current.parentElement;
    observer.observe(parent?.classList.contains("an-block") ? parent : ref.current);
    return () => observer.disconnect();
  }, [immediate]);
  return <div ref={ref} className="an-switch">
    <div className="seg an-seg" role="group" aria-label={`Вид: ${label}`}>
      <button type="button" aria-pressed={view === "chart"} onClick={() => setView("chart")}>График</button>
      <button type="button" aria-pressed={view === "table"} onClick={() => setView("table")}>Таблица</button>
    </div>
    <div hidden={view !== "chart"}>{visible ? chart : <div style={{ minHeight: 220 }} aria-busy="true" />}</div>
    <div hidden={view !== "table"} className="an-table-wrap">{table}</div>
  </div>;
}
