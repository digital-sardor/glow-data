"use client";

import { useEffect, useState, useTransition } from "react";
import { Icon, Button, Notice } from "../../components/ui";
import { cancelArchive, saveArchive } from "./tools-actions";

export function ArchiveToggle({ clientId, archived, nextVisit }: { clientId: string; archived: boolean; nextVisit: string | null }) {
  const [change, setChange] = useState<{ token: string; until: number; archived: boolean } | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, run] = useTransition();
  const [interactive, setInteractive] = useState(false);
  const bookingNotice = nextVisit ? `У клиентки есть запись на ${nextVisit}.` : "";
  useEffect(() => { setInteractive(true); }, []);

  useEffect(() => {
    if (!change) return;
    const timer = window.setTimeout(() => setChange(null), Math.max(0, change.until - performance.now()));
    return () => window.clearTimeout(timer);
  }, [change]);

  function toggle() {
    const started = performance.now();
    setError("");
    setNotice("");
    run(async () => {
      try {
        const answer = await saveArchive(clientId, archived ? "restore" : "archive");
        if ("error" in answer) { setError(answer.error); return; }
        setNotice(answer.archived ? ["Клиент в архиве.", bookingNotice].filter(Boolean).join(" ") : "Клиент возвращён в список.");
        if (started + answer.undoMs > performance.now()) {
          setChange({ token: answer.token, until: started + answer.undoMs, archived: answer.archived });
        }
      } catch {
        setError("Состояние не удалось подтвердить. Обновите карточку.");
      }
    });
  }

  function undo() {
    if (!change) return;
    const token = change.token;
    setChange(null);
    setError("");
    run(async () => {
      try {
        const result = await cancelArchive(clientId, token);
        if ("error" in result) { setError(result.error); return; }
        setNotice("Действие отменено.");
      } catch {
        setError("Отмену не удалось подтвердить. Обновите карточку.");
      }
    });
  }

  const action = <Button type="button" onClick={toggle} disabled={!interactive || busy || Boolean(change)} variant="quiet">
        {archived ? "Вернуть из архива" : "В архив"}
      </Button>;
  return <div className="stack growth-archive-control">
    <div className="growth-actions">
      {archived ? action : <details className="growth-archive-menu">
        <summary className="icon-btn" aria-label="Действия с клиентом" title="Действия с клиентом"><Icon name="more" /></summary>
        {bookingNotice && <p className="field-hint">{bookingNotice}</p>}
        {action}
      </details>}
      {change && <Button type="button" onClick={undo} disabled={busy}
        aria-label={change.archived ? "Отменить архивирование" : "Отменить восстановление"}>Отменить</Button>}
    </div>
    {notice && <Notice tone="good">{notice}</Notice>}
    {error && <Notice error>{error}</Notice>}
  </div>;
}
