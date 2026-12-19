"use client";

import { icons, type IconName } from "./icons";

// The glyph library already ships with the controls. Send only the icon props
// in server component payloads, including icons inside inactive panels.
export function Icon({ name, size, className, label, weight = "regular" }: {
  name: IconName; size?: number; className?: string; label?: string; weight?: "regular" | "duotone";
}) {
  const Glyph = icons[name];
  return <Glyph className={["icon icon-phosphor", className].filter(Boolean).join(" ")} size={size} weight={weight}
    aria-hidden={label ? undefined : true} role={label ? "img" : undefined} aria-label={label} />;
}
