"use client";

import { useState, useTransition } from "react";
import { Button, Input, Notice } from "../../components/ui";
import { CopyText } from "./copy-text";
import { saveOwnerOtp, startOwnerOtp } from "./auth-actions";

export function OtpSettings({ enabled }: { enabled: boolean }) {
  const [setup, setSetup] = useState<{ secret: string; key: string } | null>(null);
  const [disable, setDisable] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  return <div className="stack-sm">
    <p>{enabled ? "Второй шаг включён" : "Второй шаг выключен"}</p>
    {!setup && !disable && <div><Button type="button" size="sm" variant="ghost" disabled={pending} onClick={() => {
      setError("");
      if (enabled) setDisable(true);
      else start(async () => {
        try { setSetup(await startOwnerOtp()); } catch { setError("Не удалось начать настройку. Попробуйте ещё раз."); }
      });
    }}>{enabled ? "Отключить второй шаг" : "Настроить приложение"}</Button></div>}
    {(setup || disable) && <form className="stack-sm" action={data => start(async () => {
      setError("");
      try {
        const result = await saveOwnerOtp(data);
        if (result.error) setError(result.error);
        else {
          setSetup(null);
          setDisable(false);
        }
      } catch {
        setError("Связь прервалась. Проверьте настройку перед повтором.");
      }
    })}>
      {setup && <>
        <input type="hidden" name="secret" value={setup.secret} />
        <p>Добавьте аккаунт Glow Data в приложении-аутентификаторе по ключу. Выберите код с привязкой ко времени.</p>
        <div className="row"><code className="adm-otp-key">{setup.key}</code><CopyText text={setup.key} /></div>
      </>}
      <Input name="password" label="Пароль владельца" type="password" autoComplete="current-password" minLength={12} maxLength={128} required />
      <Input name="code" label="Шестизначный код" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required />
      <div className="row">
        <Button type="submit" size="sm" variant="primary" disabled={pending}>{pending ? "Проверяем…" : enabled ? "Подтвердить отключение" : "Подтвердить включение"}</Button>
        <Button type="button" size="sm" variant="ghost" onClick={() => { setSetup(null); setDisable(false); setError(""); }}>Отмена</Button>
      </div>
    </form>}
    {error && <Notice error>{error}</Notice>}
  </div>;
}
