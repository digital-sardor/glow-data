"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "../../../components/ui";
import styles from "./settings.module.css";

export type SettingsGroup = { id: string; label: string; hint: string; icon: IconName; content: ReactNode };

/* Главная «Настроек» — список групп; группа открывается своей подстраницей на том же адресе с якорем.
   Прежние ссылки модулей и тестов (#schedule-work, #expenses, #add-expense, #templates, #version…) открывают
   группу, внутри которой лежит этот якорь, и прокручивают к нему. Пустой якорь — снова список. */
export function SettingsGroups({ groups, footer }: { groups: SettingsGroup[]; footer?: ReactNode }) {
  const [open, setOpen] = useState<string | null>(null);

  // Avoid mounting every form on the settings index. Retain mounted forms and
  // drafts on return, and resolve deep links only after their DOM is available.
  const [mounted,setMounted] = useState(false);
  const fromHash = useCallback(() => {
    let hash = window.location.hash.slice(1);
    try { hash = decodeURIComponent(hash); } catch { hash = ""; }
    if (hash && !mounted) { setMounted(true); return; }
    if (!hash) { setOpen(null); return; }
    const group = groups.find(item => item.id === hash)
      ?? groups.find(item => document.getElementById(`panel-${item.id}`)?.querySelector(`[id="${CSS.escape(hash)}"]`));
    setOpen(group?.id ?? null);
    if (group?.id === hash) window.scrollTo({ top: 0 });
    else requestAnimationFrame(() => {
      const target = document.getElementById(hash);
      for (let parent = target?.parentElement?.closest("details"); parent; parent = parent.parentElement?.closest("details")) parent.open = true;
      target?.scrollIntoView({ block: "start" });
    });
  }, [groups,mounted]);

  useEffect(() => {
    fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => window.removeEventListener("hashchange", fromHash);
  }, [fromHash]);

  const current = groups.find(item => item.id === open);
  return <>
    {current ? <div className={styles.subhead}>
      <a href="#" className={styles.back} onClick={event => { event.preventDefault(); history.pushState(null, "", location.pathname + location.search); setOpen(null); window.scrollTo({ top: 0 }); }}>
        <Icon name="chevron-left" />Все настройки
      </a>
      <h2>{current.label}</h2>
    </div> : null}
    {!current && <nav className={`card card-flush ${styles.menu}`} aria-label="Группы настроек">
      <ul>
        {groups.map(group => <li key={group.id}>
          <a href={`#${group.id}`} className={styles.row}>
            <span className={styles.rowIcon}><Icon name={group.icon} /></span>
            <span className={styles.rowText}><b>{group.label}</b><small>{group.hint}</small></span>
            <Icon name="chevron-right" className={styles.rowChev} />
          </a>
        </li>)}
      </ul>
    </nav>}
    {groups.map(group => <section key={group.id} id={`panel-${group.id}`} className={styles.group}
      aria-label={group.label} hidden={group.id !== open}>
      {mounted && group.content}
    </section>)}
    {!current && footer}
  </>;
}
