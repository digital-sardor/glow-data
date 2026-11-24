"use client";

import { useEffect, useRef } from "react";
import { ActionLink, Button, Input } from "../../components/ui";

export function QuickActions() {
  const dialog = useRef<HTMLDialogElement>(null);
  function open() {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }
  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        open();
      }
    }
    // «Найти» в колонке разделов и в верхней полосе телефона (AdminShell search) открывают это же окно.
    function trigger(event: MouseEvent) {
      if ((event.target as Element | null)?.closest?.("[data-adm-search]")) open();
    }
    document.addEventListener("keydown", shortcut);
    document.addEventListener("click", trigger);
    return () => { document.removeEventListener("keydown", shortcut); document.removeEventListener("click", trigger); };
  }, []);
  return <>
    <dialog className="adm-search" ref={dialog} aria-labelledby="quick-title" onClick={event => {
      if (event.target === event.currentTarget) dialog.current?.close();
    }}>
      <div className="stack-sm">
        <header className="row row-center">
          <h2 id="quick-title">Поиск и действия</h2>
          <Button variant="ghost" size="sm" onClick={() => dialog.current?.close()}>Закрыть</Button>
        </header>
        <form action="/admin/search" method="get" className="stack-sm">
          <Input label="Кабинет, лид или оплата" name="q" type="search" maxLength={120} minLength={2} required autoFocus />
          <div><Button type="submit">Найти в панели</Button></div>
        </form>
        <div className="row" onClick={() => dialog.current?.close()}>
          <ActionLink href="/admin/sales?lead=new" size="sm">Новый лид</ActionLink>
          <ActionLink href="/admin/billing?new=1#payment" size="sm">Внести оплату</ActionLink>
          <ActionLink href="/admin/cabinets?set=grant" size="sm">Выдать Pro</ActionLink>
          <ActionLink href="/admin/inbox?view=news&edit=new" size="sm">Новая новость</ActionLink>
        </div>
        <p className="small muted">Клавиши ⌘K или Ctrl+K</p>
      </div>
    </dialog>
  </>;
}
