"use client";

import { Button } from "../../components/ui";

export function JumpToTouch() {
  return <Button variant="secondary" type="button" onClick={() => {
    const form = document.querySelector<HTMLDetailsElement>("details#new-touch");
    if (!form) return;
    form.open = true;
    form.scrollIntoView({ block: "start" });
    form.querySelector("summary")?.focus({ preventScroll: true });
  }}>Записать касание</Button>;
}
