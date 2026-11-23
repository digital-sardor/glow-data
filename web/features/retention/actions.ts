"use server";

import { revalidatePath } from "next/cache";
import { can } from "../../lib/features";
import type { FormState } from "../../lib/practice";
import { inCabinet } from "../../lib/session";
import { isReason, messageHref, templateTokens } from "./messages";

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const field = (data: FormData, key: string) => String(data.get(key) ?? "").trim();
const unavailable = "Действие недоступно в этом кабинете.";

function refresh(clientId?: string) {
  revalidatePath("/cabinet");
  revalidatePath("/cabinet/retention");
  revalidatePath("/cabinet/analytics");
  if (clientId) revalidatePath(`/cabinet/clients/${clientId}`);
}

export async function saveTemplate(_: FormState, data: FormData): Promise<FormState> {
  const key = field(data, "key"), body = field(data, "body");
  const knownTokens = new Set<string>(templateTokens);
  if (!isReason(key) || !body || [...body].length > 1000) return { error: "Введите текст до 1000 знаков." };
  if ([...body.matchAll(/\{[^{}]*\}/gu)].some(match => !knownTokens.has(match[0]))) {
    return { error: "Проверьте слова для подстановки в фигурных скобках." };
  }
  const saved = await inCabinet(async sql => {
    if (!await can("templates", sql)) return false;
    await sql`insert into glow.retention_templates (key, body) values (${key}, ${body})
      on conflict (cabinet_id, key) do update set body = excluded.body`;
    return true;
  });
  if (!saved) return { error: unavailable };
  refresh();
  revalidatePath("/cabinet/settings");
  return { error: "" };
}

export async function changeContact(_: FormState, data: FormData): Promise<FormState> {
  const clientId = field(data, "clientId"), choice = field(data, "choice");
  if (!uuid.test(clientId) || !["snooze", "mute", "resume"].includes(choice)) return { error: "Проверьте действие." };
  const saved = await inCabinet(async sql => {
    if (!await can("retention", sql)) return false;
    const [row] = await sql`
      insert into glow.retention_preferences (client_id, snoozed_until, do_not_contact)
      select id, case when ${choice} = 'snooze' then glow.business_date() + 7 end, ${choice} = 'mute'
      from glow.clients where id = ${clientId}
      on conflict (cabinet_id, client_id) do update
        set snoozed_until = excluded.snoozed_until, do_not_contact = excluded.do_not_contact
        where ${choice} <> 'snooze' or not glow.retention_preferences.do_not_contact
      returning client_id`;
    return !!row;
  });
  if (!saved) return { error: unavailable };
  refresh(clientId);
  return { error: "" };
}

export async function recordTouch(_: FormState, data: FormData): Promise<FormState> {
  const id = field(data, "id"), clientId = field(data, "clientId"), key = field(data, "key"), channel = field(data, "channel");
  if (!uuid.test(id) || !uuid.test(clientId) || !isReason(key) || (channel !== "whatsapp" && channel !== "telegram")) {
    return { error: "Проверьте получателя и шаблон." };
  }
  const saved = await inCabinet(async sql => {
    if (!await can("retention", sql)) return false;
    const [client] = await sql<{ name: string; phone: string; muted: boolean }[]>`
      select c.name, c.phone, coalesce(p.do_not_contact, false) as muted
      from glow.clients c left join glow.retention_preferences p on p.client_id = c.id where c.id = ${clientId}`;
    if (!client || client.muted || !messageHref({ ...client, channel }, "check")) return false;
    await sql`insert into glow.retention_touches (id, client_id, template_key, channel)
      values (${id}, ${clientId}, ${key}, ${channel}) on conflict (id) do nothing`;
    return true;
  });
  if (!saved) return { error: unavailable };
  refresh(clientId);
  return { error: "" };
}
