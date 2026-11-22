"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/* Появление при прокрутке (ui-kit-spec): блок ниже первого экрана поднимается на 8 px и проявляется, когда до него докрутили.
   Служебный класс снимается после появления. Если в системе «уменьшить движение» — ничего не делаем. */
export function Reveal() {
  const pathname = usePathname();
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
    const blocks = [...document.querySelectorAll<HTMLElement>(".app-main .ui-section")]
      .filter(block => block.getBoundingClientRect().top > window.innerHeight);
    const observer = new IntersectionObserver(entries => {
      let step = 0;
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const block = entry.target as HTMLElement;
        observer.unobserve(block);
        block.style.animationDelay = `${Math.min(step++, 7) * 45}ms`;
        block.classList.replace("reveal-wait", "reveal-in");
        block.addEventListener("animationend", () => { block.classList.remove("reveal-in"); block.style.animationDelay = ""; }, { once: true });
      }
    }, { rootMargin: "0px 0px -40px 0px" });
    for (const block of blocks) { block.classList.add("reveal-wait"); observer.observe(block); }
    return () => { observer.disconnect(); blocks.forEach(block => block.classList.remove("reveal-wait", "reveal-in")); };
  }, [pathname]);
  return null;
}
