"use client";

import { useState } from "react";
import { Stack } from "../../components/ui";
import { MessageComposer } from "../../components/ui/message";
import { MutationForm } from "../../components/ui/mutation-form";
import { recordTouch } from "./actions";
import { ContactPreference } from "./contact-preference";
import type { ContactItem } from "./data";
import { channelNames, labels, messageHref, phoneDigits, renderTemplate, type Channel, type Language,
  type Localization, type MessageKey, type Templates } from "./messages";
import { uzbekReview } from "./uzbek";

export default function ContactComposer({ row, alternatives = [], templates, windows, serviceWindows, campaignId, children }: {
  row: ContactItem;
  alternatives?: ContactItem[];
  serviceWindows?: Record<string, Localization>;
  templates: Templates;
  windows?: Localization;
  campaignId?: string;
  children?: React.ReactNode;
}) {
  const [channel, setChannel] = useState<Channel>(row.channel === "whatsapp" ? "whatsapp" : "telegram");
  const [language, setLanguage] = useState<Language>("ru");
  const [opened, setOpened] = useState<{ id: string; key: MessageKey; channel: Channel } | null>(null);
  const drafts = [row, ...alternatives].map(({ kind, amount, serviceName }) => ({
    key: kind, label: labels[kind], text: renderTemplate(templates[kind][language], { name: row.name, amount, windows: (serviceName && serviceWindows ? serviceWindows[serviceName] : windows)?.[language], language }),
  }));
  return <Stack>
    <div className="chips chips-row" role="group" aria-label="Мессенджер">
      {(["telegram", "whatsapp"] as const).map(item => <button key={item} type="button" className="chip"
        aria-pressed={channel === item} onClick={() => setChannel(item)}>{channelNames[item]}</button>)}
    </div>
    <div className="chips chips-row" role="group" aria-label="Язык сообщения">
      <button type="button" className="chip" aria-pressed={language === "ru"} onClick={() => setLanguage("ru")}>Русский</button>
      <button type="button" className="chip" aria-pressed={language === "uz"} onClick={() => setLanguage("uz")}>O‘zbekcha</button>
    </div>
    {language === "uz" && <p role="status">{uzbekReview}</p>}
    <MessageComposer key={language}
      to={row.name} phone={row.phone} channel={channel} templates={drafts} defaultKey={row.kind}
      hint={phoneDigits(row.phone) ? "Сообщение останется черновиком. Отправьте его в мессенджере." : "Укажите корректный номер в карточке клиента."}
      hrefFor={text => messageHref({ ...row, channel }, text)}
      onOpen={key => setOpened({ id: crypto.randomUUID(), key: key as MessageKey, channel })}
    />
    {opened && <MutationForm key={opened.id} save={recordTouch} submit="Отметить отправленным" done="Касание записано">
      <input type="hidden" name="id" value={opened.id} />
      <input type="hidden" name="clientId" value={row.clientId} />
      <input type="hidden" name="key" value={opened.key} />
      <input type="hidden" name="channel" value={opened.channel} />
      {opened.key.startsWith("care_") && row.visitId && <input type="hidden" name="visitId" value={row.visitId} />}
      {campaignId && <input type="hidden" name="campaignId" value={campaignId} />}
    </MutationForm>}
    <Stack>
      <ContactPreference clientId={row.clientId} choice="snooze" />
      <ContactPreference clientId={row.clientId} choice="mute" />
    </Stack>
    {children}
  </Stack>;
}
