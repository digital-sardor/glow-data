import type { TransactionSql } from "postgres";

export const inlineChoiceLimit = 100;
export type ClientChoice = { id: string; name: string; detail?: string };
export const clientNameKey = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
export const choiceLabel = (client: ClientChoice) => client.detail ? `${client.name} · ${client.detail}` : client.name;

/** Подпись нужна только тёзкам. При совпадении последних цифр показываем также
 * короткий код из адреса карточки. Не меняем само имя, в том числе в сообщениях. */
export function nameDetails(rows: { id: string; name: string; tail: string }[]) {
  const groups = new Map<string, typeof rows>();
  for (const row of rows) {
    const key = clientNameKey(row.name);
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  const details = new Map<string, string>();
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const counts = new Map<string, number>();
    for (const { tail } of group) counts.set(tail, (counts.get(tail) ?? 0) + 1);
    for (const { id, tail } of group) {
      const masked = tail ? "•• " + tail : "";
      const code = !tail || counts.get(tail)! > 1 ? cardCode(id) : "";
      details.set(id, [masked, code].filter(Boolean).join(" · "));
    }
  }
  return details;
}

export const cardCode = (id: string) => "Карта " + id.slice(0, 8).toUpperCase();

export async function clientChoices(sql: TransactionSql, activeOnly = false): Promise<ClientChoice[]> {
  const rows = await sql<{ id: string; name: string; tail: string }[]>`
    select id, name, right(regexp_replace(phone, '[^0-9]', '', 'g'), 4) as tail
    from glow.clients ${activeOnly ? sql`where archived_at is null` : sql``} order by name, id`;
  const details = nameDetails(rows);
  return rows.map(({ id, name }) => details.has(id) ? { id, name, detail: details.get(id) } : { id, name });
}

/** Для отдельной карточки или плана дня выбираем только соответствующие имена.
 * Совпадения считаем во всём кабинете, даже если сегодня записан один из тёзок. */
export async function relatedDetails(sql: TransactionSql, names: string[]) {
  const keys = [...new Set(names.map(clientNameKey))];
  if (!keys.length) return new Map<string, string>();
  const rows = await sql<{ id: string; name: string; tail: string }[]>`
    select id, name, right(regexp_replace(phone, '[^0-9]', '', 'g'), 4) as tail
    from glow.clients where lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g'))) = any(${keys}::text[])`;
  return nameDetails(rows);
}
