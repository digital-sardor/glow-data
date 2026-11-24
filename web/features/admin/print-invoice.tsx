"use client";

import { Button } from "../../components/ui";

export function PrintInvoice() {
  return <Button size="sm" type="button" onClick={() => window.print()}>Распечатать</Button>;
}
