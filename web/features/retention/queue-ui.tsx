"use client";

import { useState } from "react";
import { ActionLink, Button, Empty, Section, Sheet, Stack, type IconName } from "../../components/ui";
import { ActionItem, ActionList } from "../../components/ui/cards";
import { MessageComposer } from "../../components/ui/message";
import { MutationForm } from "../../components/ui/mutation-form";
import { dateText } from "../../lib/dates";
import { changeContact, recordTouch } from "./actions";
import type { ContactItem, DueItem } from "./data";
import { channelNames, labels, messageHref, phoneDigits, reasons, renderTemplate, type Channel, type Language, type Localization, type MessageKey, type Reason, type Templates } from "./messages";

import { uzbekReview } from "./uzbek";

const icons: Record<Reason, IconName> = {
  course: "course", repeat: "clock", control: "check", cancelled: "close", long: "clock", birthday: "sparkle", debt: "debt",
};

function reasonText(row: DueItem) {
  switch (row.kind) {
    case "course": return `${row.detail} · окно закончилось ${dateText(row.due)}`;
    case "repeat":
    case "control": return `${row.serviceName ?? row.detail} · с ${dateText(row.due)}`;
    case "cancelled": return `Запись на ${dateText(row.due)} отменена${row.serviceName ? " · " + row.serviceName : ""}`;
    case "long": return `Последний визит ${dateText(row.due)}${row.serviceName ? " · " + row.serviceName : ""}`;
    case "birthday": return dateText(row.due);
    case "debt": return "Остаток по оплате";
  }
}

export function ContactPreference({ clientId, choice }: { clientId: string; choice: "snooze" | "mute" | "resume" }) {
  const label = { snooze: "Напомнить через неделю", mute: "Не беспокоить", resume: "Возобновить напоминания" }[choice];
  return <MutationForm save={changeContact} submit={label} done="Настройка сохранена">
    <input type="hidden" name="clientId" value={clientId} />
    <input type="hidden" name="choice" value={choice} />
  </MutationForm>;
}

export function ContactComposer({ row, alternatives = [], templates, windows, campaignId, children }: {
  row: ContactItem;
  alternatives?: ContactItem[];
  templates: Templates;
  windows?: Localization;
  campaignId?: string;
  children?: React.ReactNode;
}) {
  const [channel, setChannel] = useState<Channel>(row.channel === "whatsapp" ? "whatsapp" : "telegram");
  const [language, setLanguage] = useState<Language>("ru");
  const [opened, setOpened] = useState<{ id: string; key: MessageKey; channel: Channel } | null>(null);
  const drafts = [row, ...alternatives].map(({ kind, amount }) => ({
    key: kind, label: labels[kind], text: renderTemplate(templates[kind][language], { name: row.name, amount, windows: windows?.[language], language }),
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

export function Queue({ rows, templates, windows }: { rows: DueItem[]; templates: Templates; windows: Record<string, Localization> }) {
  const [filter, setFilter] = useState<Reason | "all">("all");
  const [selected, setSelected] = useState<{ id: string; kind: Reason } | null>(null);
  // В группе — три строки и «Показать ещё N»: лента из 15 одинаковых строк не читается (круги критиков K).
  const [expanded, setExpanded] = useState<Reason[]>([]);
  const items = reasons.map(kind => ({ kind, rows: rows.filter(row => row.kind === kind) })).filter(group => group.rows.length);
  const activeFilter = filter === "all" || items.some(group => group.kind === filter) ? filter : "all";
  const active = rows.find(row => row.clientId === selected?.id && row.kind === selected.kind);
  if (!rows.length) return <Empty icon="send" title="Пока некому напомнить">Здесь появятся клиентки, которым пора написать.</Empty>;

  return <Stack>
    <div className="chips chips-row" role="group" aria-label="Причина">
      <button type="button" className="chip" aria-pressed={activeFilter === "all"} onClick={() => setFilter("all")}>Все</button>
      {items.map(({ kind, rows }) => <button key={kind} type="button" className="chip" aria-pressed={activeFilter === kind}
        onClick={() => setFilter(kind)}>{labels[kind]} <span className="count">{rows.length}</span></button>)}
    </div>
    <div className="queue-groups">
    {items.filter(({ kind }) => activeFilter === "all" || activeFilter === kind).map(({ kind, rows }) =>
      <Section key={kind} title={labels[kind]} icon={icons[kind]} count={rows.length}>
        <ActionList label={labels[kind]}>
          {(activeFilter === kind || expanded.includes(kind) ? rows : rows.slice(0, 3)).map(row => <ActionItem key={row.clientId} title={row.name} reason={reasonText(row)} icon={icons[kind]}
            tone={kind === "debt" ? "bad" : kind === "course" ? "warn" : "accent"} amount={row.amount ?? undefined}
            amountLabel={row.amountLabel ?? undefined}
            meta={row.lastSent ? <>Последнее сообщение {dateText(row.lastSent)}</> : undefined}
            action={<Button size="sm" variant="ghost" icon="send" aria-label={`Написать: ${row.name}`}
              onClick={() => setSelected({ id: row.clientId, kind })}>Написать</Button>} />)}
        </ActionList>
        {activeFilter !== kind && !expanded.includes(kind) && rows.length > 3 && <div className="action-more">
          <Button variant="ghost" size="sm" onClick={() => setExpanded(list => [...list, kind])}>Показать ещё {rows.length - 3}</Button>
        </div>}
      </Section>)}
    </div>
    <Sheet open={!!active} onClose={() => setSelected(null)} title={active ? `Написать: ${active.name}` : "Написать"}>
      {active && <ContactComposer key={active.clientId + active.kind} row={active}
        alternatives={rows.filter(row => row.clientId === active.clientId && row.kind !== active.kind)} templates={templates} windows={active.serviceName ? windows[active.serviceName] : undefined}>
        <ActionLink href={`/cabinet/clients/${active.clientId}#retention-contact`} variant="ghost">Журнал касаний</ActionLink>
      </ContactComposer>}
    </Sheet>
  </Stack>;
}
