"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createContext, useContext, useState, startTransition, useActionState, useCallback, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import type { FormState } from "../../lib/practice";
import { sample } from "../../lib/runtime-events";
import { Icon, Notice, type IconName } from ".";
import { useLeaveGuard } from "./draft-vault";
import { russianValidity } from "./validity";
import { confirmRedirect, showFeedback, SuccessMark } from "./toast";

const ResultError = createContext("");
export const useResultError = () => useContext(ResultError);

function formSnapshot(form:HTMLFormElement){
  return JSON.stringify(Array.from(form.elements).flatMap(field=>{
    if(field instanceof HTMLInputElement && ["radio","checkbox"].includes(field.type))
      return [String(field.checked)];
    if(field instanceof HTMLInputElement && field.type==="hidden" && !field.hasAttribute("data-dirty-field"))return [];
    return field instanceof HTMLInputElement || field instanceof HTMLSelectElement || field instanceof HTMLTextAreaElement
      ? [field.value] : [];
  }));
}

export function MutationForm({ children, submit, save, disabled = false, variant = "secondary", icon, dock = false, block = false, sheetActions = false, before, dockShortcut, done, back, onSubmitStart, feedback, canSubmit, guardChanges = false }: {
  children: ReactNode;
  submit: string;
  save: (state: FormState, data: FormData) => Promise<FormState>;
  disabled?: boolean;
  variant?: "primary" | "secondary" | "danger";
  icon?: IconName;
  /** Кнопка закреплена внизу экрана (экраны-задачи на телефоне). */
  dock?: boolean;
  block?: boolean;
  /** Кнопка формы остаётся доступной, прокручиваются только поля листа. */
  sheetActions?: boolean;
  /** Строка над кнопкой (итог, подсказка). */
  before?: ReactNode;
  dockShortcut?: ReactNode;
  /** Короткое подтверждение после успешной отправки («Платёж сохранён»). */
  done?: string;
  feedback?: "booking" | "visit";
  /** «Назад» рядом с закреплённой кнопкой — в зоне большого пальца. */
  back?: { href: string; label: string };
  onSubmitStart?: () => void;
  canSubmit?: () => boolean;
  guardChanges?: boolean;
}) {
  const router = useRouter();
  // Обрыв сети или сбой сервера при сохранении не роняет экран в «Что-то пошло не так»: форма и введённое остаются,
  // у кнопки — «Не сохранено», ожидаемое подтверждение стирается (G-001, G-002, A-085). Переходы Next пропускаем.
  const safeSave = useCallback(async (previous: FormState, data: FormData): Promise<FormState> => {
    const started = performance.now();
    try {
      const result = await save(previous, data);
      if (!result.error) sample("save",started);
      return result;
    } catch (error) {
      const digest = error && typeof error === "object" && "digest" in error ? String((error as { digest?: unknown }).digest) : "";
      if (digest.startsWith("NEXT_")) {
        if (digest.startsWith("NEXT_REDIRECT")) sample("save",started);
        if (done) confirmRedirect(digest, done, feedback);
        throw error;
      }
      sample("save",started,true);
      return { error: typeof navigator !== "undefined" && navigator.onLine === false
        ? "Нет связи. Введённые данные остались в форме. После подключения проверьте результат перед повтором."
        : "Сервер не подтвердил сохранение. Проверьте результат перед повтором. Введённые данные остались в форме." };
    }
  }, [save, done, feedback]);
  const [state, action, pending] = useActionState(safeSave, { error: "" });
  const [edited, setEdited] = useState(false);
  const [changed,setChanged]=useState(false);
  const formRef=useRef<HTMLFormElement>(null);
  const initial=useRef("");
  useEffect(()=>{
    if(guardChanges && formRef.current)initial.current=formSnapshot(formRef.current);
  },[guardChanges]);
  useEffect(()=>{
    const form=formRef.current;
    if (!guardChanges || !form) return;
    const observer=new MutationObserver(()=>setChanged(initial.current!==formSnapshot(form)));
    for (const field of form.querySelectorAll("[data-dirty-field]"))
      observer.observe(field,{attributes:true,attributeFilter:["value"]});
    return ()=>observer.disconnect();
  },[guardChanges]);
  const unsaved=guardChanges && changed && !pending && !state.saved;
  useLeaveGuard(unsaved);
  useEffect(()=>{
    if(!unsaved)return;
    function guard(event:MouseEvent){
      if(event.defaultPrevented || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)return;
      const link=event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href]") : null;
      if(!link || link.target==="_blank" || link.download || link.origin!==location.origin ||
        (link.pathname===location.pathname && link.search===location.search))return;
      if(!confirm("В форме остались несохранённые изменения. Выйти без сохранения?")){
        event.preventDefault();
        event.stopPropagation();
      }
    }
    document.addEventListener("click",guard,true);
    return ()=>document.removeEventListener("click",guard,true);
  },[unsaved]);
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    if (!blocked) return;
    const online = () => setBlocked(false);
    window.addEventListener("online", online);
    if (navigator.onLine) online();
    return () => window.removeEventListener("online", online);
  }, [blocked]);
  const error = blocked ? "Нет связи. Форма не отправлена. Данные остались в полях."
    : !pending && !edited ? state.error : "";
  const shown = useRef<FormState | null>(null);
  useEffect(() => {
    if (pending || !state.saved || shown.current === state) return;
    shown.current = state;
    if (state.notice || done) showFeedback(state.notice || done!, feedback);
  }, [pending, state, done, feedback]);

  useEffect(() => {
    if (!state.saved) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = window.setTimeout(() => router.refresh(), reduced ? 0 : 400);
    return () => window.clearTimeout(timer);
  }, [router, state.saved]);

  function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || disabled || state.saved || (canSubmit && !canSubmit())) return;
    if (navigator.onLine === false) {
      setBlocked(true);
      return;
    }
    setBlocked(false);
    setEdited(false);
    const data = new FormData(event.currentTarget);
    onSubmitStart?.();
    startTransition(() => action(data));
  }

  const className = ["btn", variant !== "secondary" && `btn-${variant}`, (dock || block) && "btn-block", dock && "btn-lg"].filter(Boolean).join(" ");
  const button = <button type="submit" className={className} disabled={pending || disabled || state.saved} aria-busy={pending || undefined}>
    {state.saved ? <SuccessMark /> : pending ? <span className="spinner" aria-hidden="true" /> : icon && <Icon name={icon} />}
    {state.saved ? "Сохранено" : pending ? "Сохраняем…" : submit}
  </button>;
  return <form ref={formRef} data-unsaved={unsaved || undefined} className={sheetActions ? "ui-stack sheet-action-form" : "ui-stack"} action={action} onSubmit={submitForm} aria-busy={pending} inert={pending || undefined} {...russianValidity} onChange={event => {
    if(error)setEdited(true);
    if(guardChanges)setChanged(initial.current!==formSnapshot(event.currentTarget));
  }}>
    <ResultError.Provider value={error ?? ""}>
      {sheetActions ? <div className="sheet-fields ui-stack">{children}</div> : children}
    </ResultError.Provider>
    <div className={dock ? "form-actions form-actions-dock" : "form-actions"}>
      {/* Ошибка стоит у кнопки: в закреплённой панели телефона её видно сразу, без прокрутки. */}
      {error && <Notice error>{error}</Notice>}
      {before}
      {dockShortcut ? <div className="form-actions-row">{dockShortcut}{button}</div> : back ? <div className="form-actions-row">
        <Link prefetch={false} className="btn btn-lg form-back" href={back.href} aria-label={back.label}><Icon name="chevron-left" /></Link>
        {button}
      </div> : button}
    </div>
  </form>;
}
