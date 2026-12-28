"use server";

import { clientVersion } from "../../../lib/edit-version";
import { cleanTags, clientRecords } from "../../../lib/clients";
import { dayField, field, identifier, InputError, mutate, requireId, type FormState } from "../../../lib/practice";

const channels = new Set(["", "phone", "telegram", "whatsapp"]);

function profileFields(data: FormData) {
  const name = field(data, "name", 160, true);
  const phone = field(data, "phone", 64);
  const source = field(data, "source", 160);
  const contraindications = field(data, "contraindications");
  const notes = field(data, "notes");
  const birthday = dayField(data, "birthday", false) || null;
  if (birthday && (birthday < "1900-01-01" || birthday > "2030-12-31")) throw new InputError("Проверьте год рождения.");
  const channel = field(data, "channel", 16);
  if (!channels.has(channel)) throw new InputError("Выберите способ связи из списка.");
  const tags = cleanTags(field(data, "tags", 600).split(","));
  return { name, phone, source, contraindications, notes, birthday, channel, tags };
}

/** Новый клиент или правка карточки: прежние поля и новые (день рождения, метки, способ связи). */
export async function saveClientProfile(clientId: string | null, version: string | null, _: FormState, data: FormData) {
  return mutate(async sql => {
    const value = profileFields(data);
    if (!clientId) {
      const [created] = await sql<{ id: string }[]>`
        insert into glow.clients (name, phone, source, contraindications, notes, birthday, contact_channel, tags)
        values (${value.name}, ${value.phone}, ${value.source}, ${value.contraindications}, ${value.notes},
          ${value.birthday}, ${value.channel}, ${value.tags}) returning id`;
      return `/cabinet/clients/${created.id}`;
    }
    const [current] = await clientRecords(sql, requireId(clientId));
    if (!current || clientVersion(current) !== version)
      throw new InputError("Карточка изменилась. Обновите страницу и сверьте данные перед сохранением.");
    const [updated] = await sql`update glow.clients set name = ${value.name}, phone = ${value.phone}, source = ${value.source},
      contraindications = ${value.contraindications}, notes = ${value.notes}, birthday = ${value.birthday},
      contact_channel = ${value.channel}, tags = ${value.tags}
      where id = ${requireId(clientId)} returning id`;
    if (!updated) throw new InputError("Клиент не найден.");
    return `/cabinet/clients/${clientId}`;
  });
}

export async function addClientNote(clientId: string, _: FormState, data: FormData) {
  return mutate(async sql => {
    const body = field(data, "body", 1000, true);
    const pinned = data.get("pinned") === "on";
    await sql`insert into glow.client_notes (client_id, body, pinned) values (${requireId(clientId)}, ${body}, ${pinned})`;
    return `/cabinet/clients/${clientId}#notes`;
  });
}

export async function pinClientNote(clientId: string, noteId: string, pinned: boolean, _: FormState) {
  return mutate(async sql => {
    const [note] = await sql`update glow.client_notes set pinned = ${pinned}
      where id = ${requireId(noteId)} and client_id = ${requireId(clientId)} returning id`;
    if (!note) throw new InputError("Заметка не найдена.");
    return `/cabinet/clients/${clientId}#notes`;
  });
}

export async function deleteClientNote(clientId: string, noteId: string, _: FormState) {
  return mutate(async sql => {
    const [note] = await sql`delete from glow.client_notes
      where id = ${requireId(noteId)} and client_id = ${requireId(clientId)} returning id`;
    if (!note) throw new InputError("Заметка не найдена.");
    return `/cabinet/clients/${clientId}#notes`;
  });
}

/** Метка сразу нескольким клиентам (выбор нескольких в списке). Возвращает обратно в список с тем же видом. */
export async function tagClients(_: FormState, data: FormData) {
  return mutate(async sql => {
    // Одно поле вместо тысяч скрытых inputs. Старые формы по-прежнему принимаются.
    const ids = [...new Set(data.getAll("ids").flatMap(value => String(value).split(",")).filter(Boolean))];
    if (!ids.length) throw new InputError("Выберите клиентов.");
    if (ids.length > 10000) throw new InputError("За один раз можно изменить метки у 10 000 клиентов. Сузьте выбор фильтрами.");
    if (!ids.every(identifier)) throw new InputError("Выбранная запись не найдена.");
    const [tag] = cleanTags([field(data, "tag", 32, true)]);
    if (!tag) throw new InputError("Метка — от 1 до 32 знаков, без запятых.");
    const remove = data.get("mode") === "remove";
    const [{ found, full }] = await sql<{ found: number; full: number }[]>`
      select count(*)::int as found, count(*) filter (where cardinality(tags)>=12 and not exists(select from unnest(tags) t where lower(t)=lower(${tag})))::int as full
      from glow.clients where id = any(${ids}::uuid[])`;
    if (found !== ids.length) throw new InputError("Список изменился. Обновите страницу и повторите выбор.");
    if (!remove && full) throw new InputError(`У части клиентов уже 12 меток (${full}). Сначала снимите лишнюю метку. Изменения не внесены.`);
    const changed = remove
      ? await sql`update glow.clients set tags = array(select t from unnest(tags) t where lower(t)<>lower(${tag})) where id = any(${ids}::uuid[]) and exists(select from unnest(tags) t where lower(t)=lower(${tag})) returning id`
      : await sql`update glow.clients set tags = tags || ${tag}::text
          where id = any(${ids}::uuid[]) and not exists(select from unnest(tags) t where lower(t)=lower(${tag})) and cardinality(tags) < 12 returning id`;
    const back = field(data, "back", 600);
    const safe = back.startsWith("/cabinet/clients") ? back : "/cabinet/clients";
    void changed;
    return safe;
  });
}

export async function reopenAgreement(client: string, agreement: string, _: FormState) {
  return mutate(async sql => {
    const [row] = await sql`update glow.agreements set resolved_on=null
      where id=${requireId(agreement)} and client_id=${requireId(client)} returning id`;
    if (!row) throw new InputError("Договорённость не найдена.");
    return "/cabinet/clients/" + client + "#agreements";
  });
}
