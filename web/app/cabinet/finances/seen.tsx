"use client";

import { useEffect } from "react";
import { PREF } from "../../../lib/prefs";
import { savePref } from "../prefs-actions";

/** Пятый из «первых шагов» — «Загляните в „Финансы“»: отмечаем в кабинете (D-043), что экран открыт. */
export function SeenFinances({ already }: { already: boolean }) {
  useEffect(() => { if (!already) void savePref(PREF.financesSeen, "1"); }, [already]);
  return null;
}
