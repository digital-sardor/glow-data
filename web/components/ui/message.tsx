"use client";

import { choiceKeys } from "./choice-keys";

import { useState } from "react";
import { Icon } from ".";
import "./v9.css";

/* UI kit v9 · сообщение в одно касание (D-047). Система ничего не отправляет: кнопка открывает WhatsApp или Telegram
   с готовым текстом, отправляет сам специалист. Текст можно поправить прямо в пузыре. */

export type MessageChannel = "whatsapp" | "telegram" | "phone";
export type MessageTemplate = { key: string; label: string; text: string };

const digits = (phone: string) => phone.replace(/\D/g, "");
/** Ссылка по умолчанию. Модуль возврата (web/features/retention → messageLink) может передать свою через проп `hrefFor`. */
export function messageHref(channel: MessageChannel, phone: string, text: string) {
  if (channel === "whatsapp") return `https://wa.me/${digits(phone)}?text=${encodeURIComponent(text)}`;
  if (channel === "telegram") return `https://t.me/share/url?url=${encodeURIComponent(" ")}&text=${encodeURIComponent(text)}`;
  return `sms:+${digits(phone)}?&body=${encodeURIComponent(text)}`;
}
const channelName: Record<MessageChannel, string> = { whatsapp: "WhatsApp", telegram: "Telegram", phone: "СМС" };

/** Предпросмотр сообщения: кому, шаблон чипами, текст пузырём, кнопка открыть мессенджер. `onSent` — отметить касание. */
export function MessageComposer({ to, phone, channel, templates, defaultKey, onOpen, hint, hrefFor }: {
  to: string; phone: string; channel: MessageChannel; templates: MessageTemplate[]; defaultKey?: string;
  onOpen?: (key: string, text: string) => void; hint?: string;
  /** Своя ссылка модуля на текущий текст (адресат тот же). null — кнопки открыть нет. Без пропа — `messageHref`. */
  hrefFor?: (text: string) => string | null;
}) {
  const [key, setKey] = useState(defaultKey ?? templates[0]?.key);
  const [texts, setTexts] = useState<Record<string, string>>(() => Object.fromEntries(templates.map(item => [item.key, item.text])));
  const text = texts[key] ?? "";
  const href = hrefFor ? hrefFor(text) : messageHref(channel, phone, text);
  return <div className="msg">
    <div className="msg-to"><span className="msg-to-label">Кому</span><b>{to}</b><span className="msg-channel" data-channel={channel}>{channelName[channel]} · {phone}</span></div>
    {templates.length > 1 && <div className="chips chips-row msg-templates" role="radiogroup" aria-label="Шаблон" onKeyDown={choiceKeys}>
      {templates.map(item => <button key={item.key} type="button" role="radio" tabIndex={item.key === key ? 0 : -1} className="chip" aria-checked={item.key === key} aria-pressed={item.key === key} onClick={() => setKey(item.key)}>{item.label}</button>)}
    </div>}
    <div className="msg-thread">
      <label className="msg-bubble">
        <span className="visually-hidden">Текст сообщения</span>
        <textarea value={text} rows={Math.max(3, Math.ceil(text.length / 38))} onChange={event => setTexts(all => ({ ...all, [key]: event.target.value }))} />
      </label>
      <p className="msg-meta">{hint ?? `Текст можно изменить здесь или в ${channelName[channel]} перед отправкой.`}</p>
    </div>
    {href && <a className="btn btn-primary btn-lg btn-block msg-open" href={href} target="_blank" rel="noreferrer"
      onClick={() => onOpen?.(key, text)}>
      <Icon name="send" />Открыть {channelName[channel]}
    </a>}
  </div>;
}
