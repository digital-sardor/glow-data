"use client";
import { useState } from "react";
import { Button, Input } from "../../components/ui";
export function InviteLink({ code }: { code: string }) {
  const [message, setMessage] = useState("");
  async function copy() {
    const link = new URL("/register", location.origin);
    link.searchParams.set("invite", code);
    try {
      await navigator.clipboard.writeText(link.href);
      setMessage("Ссылка скопирована");
    } catch {
      setMessage(link.href);
    }
  }
  return (
    <div className="stack-sm">
      <Input readOnly label="Код приглашения" value={code} />
      <div>
        <Button type="button" variant="secondary" size="sm" icon="copy" onClick={copy}>
          Скопировать ссылку
        </Button>
      </div>
      {message && (
        <p role="status" className="small">
          {message}
        </p>
      )}
    </div>
  );
}
