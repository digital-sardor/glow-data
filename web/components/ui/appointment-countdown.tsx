"use client";

import { useEffect, useState } from "react";

export function AppointmentCountdown({ minutes, initial }: { minutes: number; initial: string }) {
  const [remaining, setRemaining] = useState(minutes);
  useEffect(() => {
    const start = performance.now();
    setRemaining(minutes);
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((performance.now() - start) / 60000);
      setRemaining(Math.max(0, minutes - elapsed));
      if (elapsed >= minutes) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [minutes]);
  const label = remaining === minutes ? initial : remaining === 0 ? "Время приёма"
    : remaining < 60 ? `Через ${remaining} мин`
    : `Через ${Math.floor(remaining / 60)} ч${remaining % 60 ? ` ${remaining % 60} мин` : ""}`;
  return <span className="now-clock">
    <svg viewBox="0 0 28 28" aria-hidden="true">
      <circle cx="14" cy="14" r="11" />
      <circle cx="14" cy="14" r="11" pathLength="100" strokeDasharray={`${100 - Math.min(95, remaining * 95 / 240)} 100`} />
    </svg>
    <span>{label}</span>
  </span>;
}
