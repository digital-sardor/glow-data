"use client";

import { useState } from "react";
import { ActionLink, Button, Sheet } from "../../components/ui";
import { ActionItem, ActionList } from "../../components/ui/cards";
import { dateText } from "../../lib/dates";
import type { ContactItem } from "./data";
import { labels, type Localization, type Templates } from "./messages";
import { ContactComposer } from "./queue-ui";

export function BatchContacts({ rows, templates, windows, label, campaignId }: {
  rows: ContactItem[];
  templates: Templates;
  windows: Record<string, Localization>;
  label: string;
  campaignId?: string;
}) {
  const keyOf = (item: ContactItem) => [item.clientId, item.kind, item.visitId].join(":");
  const [selected, select] = useState<string>();
  const current = rows.find(item => keyOf(item) === selected);
  return <>
    <ActionList label={label}>{rows.map(row => <ActionItem key={keyOf(row)} icon="send" title={row.name}
      reason={`${row.serviceName ?? labels[row.kind]} · ${campaignId ? "последний визит " : labels[row.kind] + " · "}${dateText(row.due)}`}
      action={<Button size="sm" icon="send" onClick={() => select(keyOf(row))}>Написать</Button>} />)}</ActionList>
    <Sheet open={!!current} onClose={() => select(undefined)} title={current ? `Написать: ${current.name}` : "Написать"}>
      {current && <ContactComposer key={keyOf(current)} row={current} templates={templates} campaignId={campaignId}
        windows={current.serviceName ? windows[current.serviceName] : undefined}>
        <ActionLink href={`/cabinet/clients/${current.clientId}#retention-contact`} variant="ghost">Журнал касаний</ActionLink>
      </ContactComposer>}
    </Sheet>
  </>;
}
