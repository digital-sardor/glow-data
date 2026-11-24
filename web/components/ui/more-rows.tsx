"use client";

import { useEffect, useRef } from "react";

export function MoreRows({ remaining, show, step = 100, automatic = true }: {
  remaining: number; show: () => void; step?: number; automatic?: boolean;
}) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!automatic || !button.current || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { observer.disconnect(); show(); }
    }, { rootMargin: "160px" });
    observer.observe(button.current);
    return () => observer.disconnect();
  }, [automatic, remaining, show]);
  return remaining > 0 ? <button ref={button} type="button" className="btn btn-secondary" onClick={show}>
    Показать ещё {Math.min(remaining, step)}
  </button> : null;
}
