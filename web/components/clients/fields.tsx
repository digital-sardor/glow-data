"use client";

import "./clients.css";
import { useId, useState, type KeyboardEvent } from "react";
import { Disclosure, Field, Icon, Input, Row } from "../ui";
import { Select } from "../ui/pickers";

export type ClientProfile = {
  id: string; name: string; phone: string; source: string; contraindications: string; notes: string;
  birthday: string | null; tags: string[]; channel: string;
};

const sourceIdeas = ["Instagram", "Рекомендация", "Telegram", "2GIS"];

/** Метки: чипы с крестиком, ввод с подсказкой уже использованных. В форму уходит одна строка через запятую. */
export function TagInput({ value, suggestions, name = "tags" }: { value: string[]; suggestions: string[]; name?: string }) {
  const [tags, setTags] = useState(value);
  const [draft, setDraft] = useState("");
  const listId = useId();
  const add = (raw: string) => {
    const tag = raw.replace(/,/g, " ").replace(/\s+/g, " ").trim().slice(0, 32);
    if (tag && tags.length < 12 && !tags.some(item => item.toLowerCase() === tag.toLowerCase())) setTags([...tags, tag]);
    setDraft("");
  };
  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if ((event.key === "Enter" || event.key === ",") && draft.trim()) { event.preventDefault(); add(draft); }
    if (event.key === "Backspace" && !draft && tags.length) setTags(tags.slice(0, -1));
  }
  const rest = suggestions.filter(tag => !tags.some(t=>t.toLowerCase()===tag.toLowerCase())).slice(0, 8);
  return <div className="field ui-field cl-taginput">
    <label htmlFor={listId + "-in"}>Метки</label>
    <input type="hidden" data-dirty-field name={name} value={tags.join(",")} />
    <div className="cl-taginput-box">
      {tags.map(tag => <span key={tag} className="cl-tag cl-tag-edit">{tag}
        <button type="button" onClick={() => setTags(tags.filter(item => item !== tag))} aria-label={`Убрать метку ${tag}`}><Icon name="close" /></button>
      </span>)}
      <input id={listId + "-in"} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={keys} onBlur={() => draft.trim() && add(draft)}
        list={listId} maxLength={32} placeholder={tags.length ? "Ещё метка" : "VIP, чувствительная кожа…"} autoComplete="off" enterKeyHint="done" />
      <datalist id={listId}>{suggestions.map(tag => <option key={tag} value={tag} />)}</datalist>
    </div>
    {rest.length > 0 && <div className="chips cl-tag-ideas">{rest.map(tag => <button key={tag} type="button" className="chip" onClick={() => add(tag)}><Icon name="plus" />{tag}</button>)}</div>}
    <p className="field-hint">Enter или запятая добавляют метку. До 12 меток.</p>
  </div>;
}

/** Поля карточки клиента. Главное сверху, остальное — в «Ещё о клиенте», чтобы новая запись занимала один экран. */
export function ClientProfileFields({ client, tags, compact = false }: { client?: ClientProfile; tags: string[]; compact?: boolean }) {
  const sourceList = useId();
  const more = <>
    <Row>
      <Input label="День рождения" type="date" name="birthday" defaultValue={client?.birthday ?? ""} min="1900-01-01" max="2030-12-31" />
      <Field label="Как удобнее связаться">
        <Select name="channel" defaultValue={client?.channel ?? ""}>
          <option value="">Не указано</option>
          <option value="telegram">Telegram</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="phone">Звонок</option>
        </Select>
      </Field>
    </Row>
    <TagInput value={client?.tags ?? []} suggestions={tags} />
    <Field label="Противопоказания" hint="Видны в шапке карточки и значком в списке."><textarea name="contraindications" defaultValue={client?.contraindications} maxLength={1000} /></Field>
    <Field label="Заметки" hint="Коротко о главном. Остальное — в заметках карточки."><textarea name="notes" defaultValue={client?.notes} maxLength={1000} /></Field>
  </>;
  return <>
    <Input label="Имя клиента" name="name" defaultValue={client?.name} maxLength={160} required autoComplete="off" />
    <Row>
      <Input label="Телефон" type="tel" name="phone" defaultValue={client?.phone} maxLength={64} inputMode="tel" placeholder="+998 90 …"
        pattern="(?:[+\s\(\)\-]*[0-9]){5,15}[+\s\(\)\-]*" title="Введите от 5 до 15 цифр." />
      <Input label="Источник" name="source" defaultValue={client?.source} maxLength={160} list={sourceList}
        placeholder="Instagram, 2GIS…" />
    </Row>
    <datalist id={sourceList}>{sourceIdeas.map(source => <option key={source} value={source} />)}</datalist>
    {compact ? <Disclosure summary="Ещё о клиенте: противопоказания, день рождения, метки, заметки" icon="plus" quiet>{more}</Disclosure> : more}
  </>;
}
