"use client";

import { choiceKeys } from "./choice-keys";

import Link from "next/link";
import { createContext, useActionState, useContext, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { clearPrivateDrafts } from "./draft-vault";
import { clearCloseDrafts, removeExpiredCloseDrafts } from "../../app/cabinet/appointments/close-draft";
import { saveProfile } from "../../app/cabinet/profile-actions";
import { Icon, Notice } from ".";
import { GrowthSearchButton } from "../../features/growth/launcher";
import { useCan } from "../../features/tier/client";
import { TierSwitch } from "../../features/tier/switch";
import type { Tier } from "../../features/tier/data";
import { Sheet } from "./pickers";

/* Меню профиля (D-026, глава книги «Профиль и настройки»). «Выйти» больше не стоит в нижней панели:
   аватар открывает лист — кто вошёл, тема, «Первые шаги», и последним, после черты, выход с подтверждением.
   На ноутбуке аватар внизу боковой панели, на телефоне — в шапке разделов. */

export type ThemeChoice = "light" | "dark" | "system";
type Profile = { tier: Tier; selfTier: boolean; email: string; name: string | null; title: string | null; logout: () => Promise<void>; steps: { done: number; total: number } };
const ProfileContext = createContext<Profile | null>(null);

export function ProfileProvider({ value, children }: { value: Profile; children: ReactNode }) {
  useEffect(() => {
    const prune = () => { try { removeExpiredCloseDrafts(localStorage); } catch { /* закрытый режим */ } };
    prune();
    window.addEventListener("focus", prune);
    return () => window.removeEventListener("focus", prune);
  }, []);
  return <ProfileContext.Provider value={value}>{children}</ProfileContext.Provider>;
}

const STORE = "glow-theme";
const systemDark = () => window.matchMedia("(prefers-color-scheme: dark)").matches;
export function readTheme(): ThemeChoice {
  try { const value = localStorage.getItem(STORE); if (value === "dark" || value === "system") return value; } catch { /* закрытый режим */ }
  return "light";
}
const PAPER = { light: "#FFFFFF", dark: "#101114" } as const;
/** Тема меняется одним кадром: переходы цвета на время смены выключены, полоса Safari берёт цвет бумаги выбранной темы. */
export function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  const next = choice === "system" ? (systemDark() ? "dark" : "light") : choice;
  if (root.dataset.theme !== next) {
    root.classList.add("theme-switching");
    root.dataset.theme = next;
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove("theme-switching")));
  }
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach(meta => { meta.content = PAPER[next]; meta.removeAttribute("media"); });
}

/** Инициалы: по имени («Ойдин Рашидова» → «ОР»), без имени — по почте («demo@…» → «DE»). */
function letters(email: string, name: string | null) {
  if (name) { const words = name.split(/\s+/).filter(Boolean); return ((words[0]?.[0] ?? "") + (words[1]?.[0] ?? "")).toUpperCase() || "·"; }
  const local = email.split("@")[0] ?? "";
  const parts = local.split(/[._+-]+/).filter(Boolean);
  return (parts.length > 1 ? parts[0][0] + parts[1][0] : local.slice(0, 2)).toUpperCase() || "·";
}

export function ProfileButton({ place, search = true }: { place: "nav" | "head"; search?: boolean }) {
  const profile = useContext(ProfileContext);
  const showSearch = useCan("growthStart") && search;
  const [open, setOpen] = useState(false);
  // Аватар виден ещё до подключения React. Не теряем это нажатие.
  const waitId = useId();
  const wait = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const node = wait.current;
    if (node?.hidePopover && node.matches(":popover-open")) {
      node.hidePopover();
      setOpen(true);
    }
  }, []);
  if (!profile) return null;
  const mark = <span className="avatar avatar-me" aria-hidden="true">{letters(profile.email, profile.name)}</span>;
  return <>
    {place === "head" && showSearch && <span className="only-narrow"><GrowthSearchButton /></span>}
    <span id={waitId} ref={wait} popover="auto" className="dialog-wait" role="status">Открываем профиль…</span>
    {place === "nav"
      ? <button type="button" className="profile-trigger" popoverTarget={waitId} onClick={event => { event.preventDefault(); setOpen(true); }} aria-haspopup="dialog" aria-label="Профиль и настройки">
          {mark}<span className="profile-trigger-text"><b>{profile.name ?? profile.email}</b><small>{profile.title ?? "Профиль и настройки"}</small></span>
          <Icon name="chevron-up" className="profile-trigger-chev" />
        </button>
      : <button type="button" className="profile-head only-narrow" popoverTarget={waitId} onClick={event => { event.preventDefault(); setOpen(true); }} aria-haspopup="dialog" aria-label="Профиль и настройки">{mark}</button>}
    <ProfileSheet open={open} onClose={() => setOpen(false)} profile={profile} mark={mark} />
  </>;
}

function ProfileSheet({ open, onClose, profile, mark }: { open: boolean; onClose: () => void; profile: Profile; mark: ReactNode }) {
  const [theme, setTheme] = useState<ThemeChoice>("light");
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, formAction, saving] = useActionState(saveProfile, { error: "" });
  const [leaving, setLeaving] = useState(false);
  const stay = useRef<HTMLButtonElement>(null);
  const nameField = useRef<HTMLInputElement>(null);
  useEffect(() => { if (editing) nameField.current?.focus({ preventScroll: true }); }, [editing]);
  useEffect(() => { if (open) { setTheme(readTheme()); setConfirm(false); setEditing(false); } }, [open]);
  useEffect(() => { if (saved.saved) setEditing(false); }, [saved.saved]);
  useEffect(() => { if (confirm) stay.current?.focus(); }, [confirm]);

  function choose(next: ThemeChoice) {
    setTheme(next);
    try { localStorage.setItem(STORE, next); } catch { /* закрытый режим */ }
    applyTheme(next);
  }
  const growthStart = useCan("growthStart"), growthShare = useCan("growthShare"), growthTools = useCan("growthTools");
  const showNotifications = useCan("notifications");
  const { done, total } = profile.steps;

  return <Sheet open={open} onClose={onClose} title={confirm ? "Выйти из Glow Data?" : editing ? "Имя и кабинет" : "Профиль"}>
    {editing ? <form action={formAction} className="profile-edit stack" aria-busy={saving}>
      <div className="field">
        <label htmlFor="pm-name">Ваше имя</label>
        <input ref={nameField} id="pm-name" name="owner_name" defaultValue={profile.name ?? ""} maxLength={60} required autoComplete="name" data-autofocus />
      </div>
      <div className="field">
        <label htmlFor="pm-title">Название кабинета</label>
        <input id="pm-title" name="cabinet_title" defaultValue={profile.title ?? ""} maxLength={60} autoComplete="organization" aria-describedby="pm-title-hint" />
        <p className="field-hint" id="pm-title-hint">Можно оставить пустым. Почта — {profile.email} — остаётся логином.</p>
      </div>
      {saved.error && <Notice error>{saved.error}</Notice>}
      <div className="profile-confirm-actions">
        <button type="button" className="btn" onClick={() => setEditing(false)}>Отмена</button>
        <button type="submit" className="btn btn-primary" disabled={saving} aria-busy={saving || undefined}>{saving ? "Сохраняем…" : "Сохранить"}</button>
      </div>
    </form> : confirm ? <div className="profile-confirm">
      <p>На этом устройстве нужно будет снова ввести почту и пароль. Записи и деньги останутся в кабинете.</p>
      <div className="profile-confirm-actions">
        <button ref={stay} type="button" className="btn" onClick={() => setConfirm(false)} data-autofocus>Остаться</button>
        <form data-session-exit={leaving ? "" : undefined} action={async () => {
          setLeaving(true);
          try { clearCloseDrafts(localStorage); } catch { /* закрытый режим */ }
          await Promise.race([clearPrivateDrafts(),new Promise(resolve=>setTimeout(resolve,700))]);
          await profile.logout();
        }}>
          <button type="submit" className="btn btn-primary" disabled={leaving} aria-busy={leaving || undefined}>
            <Icon name="logout" />{leaving ? "Выходим…" : "Выйти"}
          </button>
        </form>
      </div>
    </div> : <div className="profile-menu">
      <button type="button" className="profile-who" onClick={() => setEditing(true)} aria-label="Имя и кабинет" title="Имя и кабинет"
        aria-description={[profile.name, profile.email, profile.title].filter(Boolean).join(" · ")}>
        {mark}
        <div><b>{profile.name ?? profile.email}</b><small>{profile.name ? profile.email : "Ваш кабинет Glow Data"}</small>{profile.title && <em>{profile.title}</em>}</div>
        <Icon name="edit" />
      </button>
      <div className="profile-group" role="radiogroup" aria-label="Тема">
        <span className="profile-label">Тема</span>
        <div className="seg profile-theme" onKeyDown={choiceKeys}>
          {([["light", "sun", "Светлая"], ["dark", "moon", "Тёмная"], ["system", "laptop", "Авто"]] as const).map(([value, icon, label]) =>
            <button key={value} type="button" role="radio" tabIndex={theme === value ? 0 : -1} aria-checked={theme === value} aria-pressed={theme === value}
              onClick={() => choose(value)} data-autofocus={theme === value ? "" : undefined}>
              <Icon name={icon} /><span>{label}</span>
            </button>)}
        </div>
      </div>
      <div className="profile-group">
        <span className="profile-label">Версия кабинета</span>
        <TierSwitch tier={profile.tier} editable={profile.selfTier} />
        <Link prefetch={false} className="profile-item" href="/cabinet/pro" onClick={onClose}>
          <Icon name="sparkle" /><span>Подписка и тарифы</span><Icon name="chevron-right" className="profile-item-end" />
        </Link>
      </div>
      <Link prefetch={false} className="profile-item" href="/cabinet/settings" onClick={onClose}>
        <Icon name="gear" /><span>Настройки</span><Icon name="chevron-right" className="profile-item-end" />
      </Link>
      {(growthStart || growthShare || growthTools) && <Link prefetch={false} className="profile-item" href="/cabinet/growth" onClick={onClose}>
        <Icon name="toolbox" /><span>Инструменты кабинета</span><Icon name="chevron-right" className="profile-item-end" />
      </Link>}
      {showNotifications && <Link prefetch={false} className="profile-item" href="/cabinet#day-notifications" onClick={onClose}>
        <Icon name="bell" /><span>Уведомления</span><Icon name="chevron-right" className="profile-item-end" />
      </Link>}
      <Link prefetch={false} className="profile-item" href="/cabinet?steps=1" onClick={onClose}>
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
