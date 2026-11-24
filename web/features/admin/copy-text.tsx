"use client";

import { useState } from "react";
import { Button } from "../../components/ui";

export function CopyText({ text, label = "Скопировать" }: { text: string; label?: string }) {
  const [status, setStatus] = useState("");
  return <Button type="button" variant="ghost" size="sm" onClick={async () => {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Скопировано");
    } catch {
      setStatus("Выделите текст и скопируйте");
    }
  }}>{status || label}</Button>;
}
