"use client";

import { useEffect, useState } from "react";

/** Обе комбинации работают. Подпись зависит от клавиатуры устройства. */
export function SearchShortcut({ className }: { className?: string }) {
  const [label, setLabel] = useState("");
  useEffect(() => {
    setLabel(/Mac|iPhone|iPad|iPod/i.test(navigator.platform) ? "⌘ K" : "Ctrl K");
  }, []);
  return label ? <kbd className={className} aria-hidden="true">{label}</kbd> : null;
}
