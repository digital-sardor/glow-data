"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

/* Появление при прокрутке (ui-kit-spec): блок ниже первого экрана поднимается на 8 px и проявляется, когда до него докрутили.
   Служебный класс снимается после появления. Если в системе «уменьшить движение» — ничего не делаем. */
// Экраны со скелетом загрузки приходят потоком: их HTML виден раньше, чем React его «оживит».
// Today and the client list render Reveal inside the streamed page. Reports already use
// a Suspense fallback and must not have their streamed cards modified by the outer layout.
export const STREAMED = ["/cabinet", "/cabinet/clients", "/cabinet/finances", "/cabinet/analytics"];

export function Reveal({ skip = [] }: { skip?: string[] }) {
  const pathname = usePathname();
  useEffect(() => {
    if (skip.includes(pathname)) return;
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
    }, { rootMargin: "0px 0px 60px 0px" });
    for (const block of blocks) { block.classList.add("reveal-wait"); observer.observe(block); }
    return () => { observer.disconnect(); blocks.forEach(block => block.classList.remove("reveal-wait", "reveal-in")); };
    // skip — постоянный список из макета.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);
  return null;
}
