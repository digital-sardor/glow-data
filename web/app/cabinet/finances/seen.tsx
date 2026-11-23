"use client";

import { useEffect } from "react";
import { PREF } from "../../../lib/prefs";
import { rememberPref } from "../../../lib/remember-pref";

/** Пятый из «первых шагов» — «Загляните в „Финансы“»: отмечаем в кабинете (D-043), что экран открыт. */
export function SeenFinances({ already }: { already: boolean }) {
  useEffect(() => { if (!already) rememberPref(PREF.financesSeen, "1"); }, [already]);
  return null;
}
