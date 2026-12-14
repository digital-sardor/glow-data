"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/** Выбор открывает правило отдельным GET. Пока он не совпадает с загруженным
 * правилом, сохранять старую форму нельзя. При возврате к ней черновик остаётся. */
export function RuleTarget({ cabinetId, feature, controls, children }: {
  cabinetId: string; feature: string; controls: ReactNode; children: ReactNode;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [changed, setChanged] = useState(false);
  useEffect(() => {
    const node = form.current;
    if (!node) return;
    function sync() {
      const data = new FormData(node!);
      setChanged(data.get("cabinet") !== cabinetId || data.get("feature") !== feature);
    }
    sync();
    node.addEventListener("change", sync);
    window.addEventListener("pageshow", sync);
    return () => {
      node.removeEventListener("change", sync);
      window.removeEventListener("pageshow", sync);
    };
  }, [cabinetId, feature]);

  return <>
    <form ref={form} className="stack-sm admin-form" method="get" action="/admin/system">
      {controls}
    </form>
    {changed && feature && <p className="small muted" role="status">Выбор изменился. Откройте правило для новой области или функции.</p>}
    {feature && <div hidden={changed} inert={changed || undefined}>{children}</div>}
  </>;
}
