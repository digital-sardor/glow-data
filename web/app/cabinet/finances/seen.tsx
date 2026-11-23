"use client";

import { useEffect } from "react";
import { FINANCES_SEEN } from "../../../lib/first-steps";

/** Пятый из «первых шагов» — «Загляните в „Финансы“»: отмечаем, что экран открыт. Метка живёт в браузере год. */
export function SeenFinances() {
  useEffect(() => { document.cookie = `${FINANCES_SEEN}=1; path=/cabinet; max-age=31536000; samesite=lax`; }, []);
  return null;
}
