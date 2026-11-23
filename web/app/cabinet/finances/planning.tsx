"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { Icon } from "../../../components/ui";

const sections = ["finance-planning", "profit", "income-goal", "profit-forecast", "cash-check"];

export function Planning({ children }: { children: ReactNode }) {
  const panel = useRef<HTMLDetailsElement>(null);
  const params = useSearchParams();
  const search = params.toString();
  useEffect(() => {
    function reveal() {
      const id = window.location.hash.slice(1);
      if (panel.current && sections.includes(id)) panel.current.open = true;
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [search]);
  return <details ref={panel} id="finance-planning" className="disclosure" open={params.get("planning") === "1" || undefined}>
    <summary><Icon name="plan" /><span>Планирование</span><Icon name="chevron-down" className="chev" /></summary>
    <div className="disclosure-body">{children}</div>
  </details>;
}
