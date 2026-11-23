"use client";

import { ActionLink } from "../../components/ui";

/** Ссылка в чек-листе раскрывает нужную форму и переводит фокус на её заголовок. */
export function DayLink({ href, label }: { href: string; label: string }) {
  const hash = href.split("#")[1];
  return <ActionLink href={href} size="sm" onClick={event => {
    if (!hash || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const details = document.getElementById(hash);
    if (!(details instanceof HTMLDetailsElement)) return;
    event.preventDefault();
    details.open = true;
    details.querySelector("summary")?.focus();
    details.scrollIntoView({block:"center"});
  }}>{label}</ActionLink>;
}
