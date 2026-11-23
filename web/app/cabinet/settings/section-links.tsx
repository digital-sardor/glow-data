"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./settings.module.css";

type Item = { id: string; label: string };

export function SectionLinks({ items }: { items: Item[] }) {
  const [active, setActive] = useState(items[0].id);
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const sections = items.map(item => document.getElementById(item.id)).filter((el): el is HTMLElement => !!el);
    let frame = 0;
    function update() {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        const bottom = scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
        const top = sections.filter(el => el.getBoundingClientRect().top < innerHeight / 3).at(-1);
        setActive((bottom ? sections.at(-1) : top ?? sections[0])?.id ?? items[0].id);
      });
    }
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => { cancelAnimationFrame(frame); window.removeEventListener("scroll", update); window.removeEventListener("resize", update); };
  }, [items]);
  useEffect(() => {
    const bar = nav.current, link = bar?.querySelector<HTMLElement>('[aria-current="location"]');
    if (!bar || !link) return;
    const edge = bar.getBoundingClientRect(), item = link.getBoundingClientRect();
    if (item.left < edge.left) bar.scrollLeft -= edge.left - item.left;
    else if (item.right > edge.right) bar.scrollLeft += item.right - edge.right;
  }, [active]);
  return <nav ref={nav} className={styles.links} aria-label="Разделы настроек">
    {items.map(item => <a className="chip" key={item.id} href={`#${item.id}`} aria-current={active === item.id ? "location" : undefined}>{item.label}</a>)}
  </nav>;
}
