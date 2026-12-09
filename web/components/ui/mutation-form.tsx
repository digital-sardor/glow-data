"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useCallback, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import type { FormState } from "../../lib/practice";
import { Icon, Notice, type IconName } from ".";
import { russianValidity } from "./validity";
import { dropToast, expectToast, settleToast, showFeedback, SuccessMark } from "./toast";

export function MutationForm({ children, submit, save, disabled = false, variant = "secondary", icon, dock = false, block = false, before, done, back, onSubmitStart, feedback }: {
  children: ReactNode;
  submit: string;
  save: (state: FormState, data: FormData) => Promise<FormState>;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger";
  icon?: IconName;
  /** Кнопка закреплена внизу экрана (экраны-задачи на телефоне). */
  dock?: boolean;
  block?: boolean;
  /** Строка над кнопкой (итог, подсказка). */
  before?: ReactNode;
  /** Короткое подтверждение после успешной отправки («Платёж сохранён»). */
  done?: string;
  feedback?: "booking" | "visit";
  /** «Назад» рядом с закреплённой кнопкой — в зоне большого пальца. */
  back?: { href: string; label: string };
  onSubmitStart?: () => void;
}) {
  const router = useRouter();
  // Обрыв сети или сбой сервера при сохранении не роняет экран в «Что-то пошло не так»: форма и введённое остаются,
  // у кнопки — «Не сохранено», ожидаемое подтверждение стирается (G-001, G-002, A-085). Переходы Next пропускаем.
  const safeSave = useCallback(async (previous: FormState, data: FormData): Promise<FormState> => {
    try {
      return await save(previous, data);
    } catch (error) {
      const digest = error && typeof error === "object" && "digest" in error ? String((error as { digest?: unknown }).digest) : "";
      if (digest.startsWith("NEXT_")) throw error;
      dropToast();
      return { error: typeof navigator !== "undefined" && navigator.onLine === false
        ? "Не сохранено: нет связи. Проверьте интернет и нажмите ещё раз — введённое на месте."
        : "Не сохранено: сервер не ответил. Нажмите ещё раз — введённое на месте." };
    }
  }, [save]);
  const [state, action, pending] = useActionState(safeSave, { error: "" });
  const was = useRef(false);
  useEffect(() => {
    if (pending) { was.current = true; return; }
    if (state.saved && state.notice) {
      dropToast();
      showFeedback(state.notice, feedback);
    } else if (was.current) {
      if (state.error) dropToast(); else settleToast();
    }
    was.current = false;
  }, [pending, state, feedback]);

  useEffect(() => {
    if (!state.saved) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => router.refresh(), reduced ? 0 : 400);
    return () => window.clearTimeout(timer);
  }, [router, state.saved]);

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || disabled || state.saved) return;
    const data = new FormData(event.currentTarget);
    if (done) expectToast(done, feedback);
    onSubmitStart?.();
    startTransition(() => action(data));
  }

  const className = ["btn", variant !== "secondary" && `btn-${variant}`, (dock || block) && "btn-block", dock && "btn-lg"].filter(Boolean).join(" ");
  const button = <button type="submit" className={className} disabled={pending || disabled || state.saved} aria-busy={pending || undefined}>
    {state.saved ? <SuccessMark /> : pending ? <span className="spinner" aria-hidden="true" /> : icon && <Icon name={icon} />}
    {state.saved ? "Сохранено" : pending ? "Сохраняем…" : submit}
  </button>;
  return <form className="ui-stack" action={action} onSubmit={submitForm} aria-busy={pending} {...russianValidity}>
    {children}
    <div className={dock ? "form-actions form-actions-dock" : "form-actions"}>
      {/* Ошибка стоит у кнопки: в закреплённой панели телефона её видно сразу, без прокрутки. */}
      {state.error && !pending && <Notice error>{state.error}</Notice>}
      {before}
      {back ? <div className="form-actions-row">
        <Link prefetch={false} className="btn btn-lg form-back" href={back.href} aria-label={back.label}><Icon name="chevron-left" /></Link>
        {button}
      </div> : button}
    </div>
  </form>;
}
