"use client";

import { useRouter } from "next/navigation";
import { Icon } from "../../components/ui";
import { PREF } from "../../lib/prefs";
import { savePref } from "./prefs-actions";

/** «Скрыть ленту»: настройка кабинета (D-043), видна на всех устройствах; вернуть — из меню профиля или по строке «Первые шаги N из 5». */
export function HideSteps() {
  const router = useRouter();
  return <button type="button" className="icon-btn icon-btn-sm first-steps-hide" aria-label="Скрыть ленту. Вернуть — в меню профиля"
    title="Скрыть. Вернуть — в меню профиля"
    onClick={async () => { await savePref(PREF.stepsHidden, "1", true); router.push("/cabinet"); router.refresh(); }}>
    <Icon name="close" />
  </button>;
}
