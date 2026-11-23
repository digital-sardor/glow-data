"use client";

import Link from "next/link";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from ".";
import { Sheet } from "./pickers";

/* Меню профиля (D-026, глава книги «Профиль и настройки»). «Выйти» больше не стоит в нижней панели:
   аватар открывает лист — кто вошёл, тема, «Первые шаги», и последним, после черты, выход с подтверждением.
   На ноутбуке аватар внизу боковой панели, на телефоне — в шапке разделов. */

export type ThemeChoice = "light" | "dark" | "system";
type Profile = { email: string; logout: () => Promise<void>; steps: { done: number; total: number } };
const ProfileContext = createContext<Profile | null>(null);

export function ProfileProvider({ value, children }: { value: Profile; children: ReactNode }) {
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

const STORE = "glow-theme";
const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
export function readTheme(): ThemeChoice {
  try { const value = localStorage.getItem(STORE); if (value === "dark" || value === "system") return value; } catch { /* закрытый режим */ }
  return "light";
}
export function applyTheme(choice: ThemeChoice) {
  document.documentElement.dataset.theme = choice === "system" ? (systemDark() ? "dark" : "light") : choice;
}

/** Инициалы по почте: «nigora.saidova@…» → «NS», «demo@…» → «DE». */
function letters(email: string) {
  const local = email.split("@")[0] ?? "";
  const parts = local.split(/[._+-]+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : local.slice(0, 2)).toUpperCase() || "·";
}

export function ProfileButton({ place }: { place: "nav" | "head" }) {
  const profile = useContext(ProfileContext);
  const [open, setOpen] = useState(false);
  if (!profile) return null;
  const mark = <span className="avatar avatar-me" aria-hidden="true">{letters(profile.email)}</span>;
  return <>
    {place === "nav"
      ? <button type="button" className="profile-trigger" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Профиль и настройки">
          {mark}<span className="profile-trigger-text"><b>{profile.email}</b><small>Профиль и настройки</small></span>
          <Icon name="chevron-up" className="profile-trigger-chev" />
        </button>
      : <button type="button" className="profile-head only-narrow" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-label="Профиль и настройки">{mark}</button>}
    <ProfileSheet open={open} onClose={() => setOpen(false)} profile={profile} mark={mark} />
  </>;
}

function ProfileSheet({ open, onClose, profile, mark }: { open: boolean; onClose: () => void; profile: Profile; mark: ReactNode }) {
  const [theme, setTheme] = useState<ThemeChoice>("light");
  const [confirm, setConfirm] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const stay = useRef<HTMLButtonElement>(null);
  useEffect(() => { if (open) { setTheme(readTheme()); setConfirm(false); } }, [open]);
  useEffect(() => { if (confirm) stay.current?.focus(); }, [confirm]);

  function choose(next: ThemeChoice) {
    setTheme(next);
    try { localStorage.setItem(STORE, next); } catch { /* закрытый режим */ }
    applyTheme(next);
  }
  const { done, total } = profile.steps;

  return <Sheet open={open} onClose={onClose} title={confirm ? "Выйти из Glow Data?" : "Профиль"}>
    {confirm ? <div className="profile-confirm">
      <p>На этом устройстве нужно будет снова ввести почту и пароль. Записи и деньги останутся в кабинете.</p>
      <div className="profile-confirm-actions">
        <button ref={stay} type="button" className="btn" onClick={() => setConfirm(false)} data-autofocus>Остаться</button>
        <form action={async () => { setLeaving(true); await profile.logout(); }}>
          <button type="submit" className="btn btn-primary" disabled={leaving} aria-busy={leaving || undefined}>
            <Icon name="logout" />{leaving ? "Выходим…" : "Выйти"}
          </button>
        </form>
      </div>
    </div> : <div className="profile-menu">
      <div className="profile-who">
        {mark}
        <div><b>{profile.email}</b><small>Ваш кабинет Glow Data</small></div>
      </div>
      <div className="profile-group" role="radiogroup" aria-label="Тема">
        <span className="profile-label">Тема</span>
        <div className="seg profile-theme">
          {([["light", "sun", "Светлая"], ["dark", "moon", "Тёмная"], ["system", "laptop", "Как в системе"]] as const).map(([value, icon, label]) =>
            <button key={value} type="button" role="radio" aria-checked={theme === value} aria-pressed={theme === value}
              onClick={() => choose(value)} data-autofocus={theme === value ? "" : undefined}>
              <Icon name={icon} /><span>{label}</span>
            </button>)}
        </div>
      </div>
      <Link className="profile-item" href="/cabinet?steps=1" onClick={onClose}>
        <Icon name="sparkle" /><span>Первые шаги</span>
        <small className={done >= total ? "is-done" : undefined}>{done >= total ? "Пройдены" : `${done} из ${total}`}</small>
        <Icon name="chevron-right" className="profile-item-end" />
      </Link>
      <hr className="profile-rule" />
      <button type="button" className="profile-item profile-exit" onClick={() => setConfirm(true)}>
        <Icon name="logout" /><span>Выйти</span>
      </button>
    </div>}
  </Sheet>;
}

/** Повторяет выбор темы на клиенте и следит за системой, если выбрано «Как в системе». */
export function ThemeWatch() {
  useEffect(() => {
    applyTheme(readTheme());
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const follow = () => { if (readTheme() === "system") applyTheme("system"); };
    media.addEventListener("change", follow);
    return () => media.removeEventListener("change", follow);
  }, []);
  return null;
}
