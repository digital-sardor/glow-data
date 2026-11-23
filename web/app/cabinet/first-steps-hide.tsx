"use client";

import { useRouter } from "next/navigation";
import { Icon } from "../../components/ui";
import { STEPS_HIDDEN } from "../../lib/first-steps";

/** «Скрыть ленту»: метка в браузере; вернуть — из меню профиля или по строке «Первые шаги N из 5». */
export function HideSteps() {
  const router = useRouter();
  return <button type="button" className="icon-btn icon-btn-sm first-steps-hide" aria-label="Скрыть ленту. Вернуть — в меню профиля"
    title="Скрыть. Вернуть — в меню профиля"
    onClick={() => { document.cookie = `${STEPS_HIDDEN}=1; path=/cabinet; max-age=31536000; samesite=lax`; router.push("/cabinet"); router.refresh(); }}>
    <Icon name="close" />
  </button>;
}
