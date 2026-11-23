"use client";

import { useActionState, useState } from "react";
import { ActionLink, Button, Field, Input, Notice, Stack } from "../../components/ui";
import type { PublicKind } from "./public-data";
import { issueLink } from "./public-actions";

export function IssuePublicLink({ kind, appointmentId, active }: { kind: PublicKind; appointmentId: string; active: boolean }) {
  const [result, issue, pending] = useActionState(issueLink, { error: "" });
  const [copy, setCopy] = useState<"copied" | "failed" | null>(null);
  return <Stack>
    <form className="ui-stack" action={issue} aria-busy={pending} onSubmit={() => setCopy(null)}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="appointmentId" value={appointmentId} />
      {kind === "booking" && <>
        <Input name="address" label="Адрес кабинета" maxLength={240} />
        <Field label="Памятка для клиентки" hint="Публичный текст без имени, телефона и сведений о здоровье">
          <textarea name="note" rows={2} maxLength={500} />
        </Field>
      </>}
      {result.error && <Notice error>{result.error}</Notice>}
      <div className="form-actions"><Button type="submit" disabled={pending}>{pending ? "Готовим ссылку…" : "Создать ссылку"}</Button></div>
    </form>
    {active && result.path && <div className="links-row">
      <Button type="button" variant="primary" icon="copy" onClick={async () => {
        try {
          await navigator.clipboard.writeText(new URL(result.path!, location.origin).href);
          setCopy("copied");
        } catch { setCopy("failed"); }
      }}>Скопировать ссылку</Button>
      <ActionLink href={result.path} target="_blank" rel="noreferrer" variant="ghost">Открыть ссылку</ActionLink>
      {copy && <span role="status">{copy === "copied" ? "Ссылка скопирована" : "Откройте ссылку и скопируйте адрес из браузера."}</span>}
    </div>}
  </Stack>;
}
