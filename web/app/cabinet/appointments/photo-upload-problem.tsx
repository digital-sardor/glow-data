"use client";

import { Button, Notice } from "../../../components/ui";

export function PhotoUploadProblem({ error, retry, discard }: {
  error: string;
  retry?: () => void;
  discard: () => void;
}) {
  if (!error) return null;
  return <div className="stack ui-stack" id={retry ? "photo-upload-recovery" : undefined} tabIndex={retry ? -1 : undefined}>
    <Notice error>{error}</Notice>
    {retry && <div className="chips">
      <Button type="button" icon="refresh" onClick={retry}>Повторить загрузку</Button>
      <Button type="button" variant="quiet" onClick={discard}>Отказаться от повтора</Button>
    </div>}
  </div>;
}
