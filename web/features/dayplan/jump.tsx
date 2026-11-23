"use client";

import { useEffect } from "react";
import { ActionLink } from "../../components/ui";

/** Ссылка в чек-листе раскрывает нужную форму и переводит фокус на её заголовок. */
export function DayLink({ href, label }: { href: string; label: string }) {
  const hash = href.split("#")[1];
  return (
    <ActionLink
      href={href}
      size="sm"
      onClick={(event) => {
        if (!hash || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const details = document.getElementById(hash);
        if (!(details instanceof HTMLDetailsElement)) return;
        event.preventDefault();
        details.open = true;
        details.querySelector("summary")?.focus();
        details.scrollIntoView({ block: "center" });
      }}
    >
      {label}
    </ActionLink>
  );
}

/** Переход из профиля или уведомления может открыть страницу сразу с якорем. */
export function DayAnchors({ section, date }: { section: string; date: string }) {
  useEffect(() => {
    function reveal() {
      const id = window.location.hash.slice(1);
      if (!id.startsWith("reminder-") && id !== "day-cash" && id !== "day-milestones") return;
      const target = document.getElementById(id);
      if (target instanceof HTMLDetailsElement && document.getElementById(section)?.contains(target)) {
        target.open = true;
        // Цель может лежать внутри свёрнутого «Проверить день» — раскрываем и его.
        for (let parent = target.parentElement?.closest("details"); parent; parent = parent.parentElement?.closest("details")) parent.open = true;
        target.scrollIntoView({ block: "center" });
      }
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [section, date]);
  return null;
}
