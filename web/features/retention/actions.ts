"use server";

import { revalidatePath } from "next/cache";
import { can } from "../../lib/features";
import type { FormState } from "../../lib/practice";
import { inCabinet } from "../../lib/session";
import { isTemplateKey, messageHref, templateTokens } from "./messages";
import { field, refresh, unavailable, uuid } from "./form";

export async function saveTemplate(_: FormState, data: FormData): Promise<FormState> {
  const key = field(data, "key"), body = field(data, "body"), language = field(data, "language") || "ru";
  const knownTokens = new Set<string>(templateTokens);
  if (!isTemplateKey(key) || !["ru", "uz"].includes(language) || !body || [...body].length > 1000) return { error: "Введите текст до 1000 знаков." };
  if ([...body.matchAll(/\{[^{}]*\}/gu)].some(match => !knownTokens.has(match[0]))) {
    return { error: "Проверьте слова для подстановки в фигурных скобках." };
  }
  const storageKey = language === "uz" ? key + "_uz" : key;
  const saved = await inCabinet(async sql => {
    if (!await can("templates", sql)) return false;
    if (key === "campaign" && !await can("campaigns", sql)) return false;
    if (key.startsWith("care_") && !await can("followup", sql)) return false;
    await sql`insert into glow.retention_templates (key, body) values (${storageKey}, ${body})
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
  if (!uuid.test(id) || !uuid.test(clientId) || !isTemplateKey(key) || (channel !== "whatsapp" && channel !== "telegram")) {
    return { error: "Проверьте получателя и шаблон." };
  }
  const visitId = field(data, "visitId"), campaignId = field(data, "campaignId");
  const required = key === "campaign" ? "campaigns" : key.startsWith("care_") ? "followup" : "retention";
  if ((required === "followup" ? !uuid.test(visitId) : !!visitId) ||
    (required === "campaigns" ? !uuid.test(campaignId) : !!campaignId)) return { error: "Проверьте основание для сообщения." };
  const saved = await inCabinet(async sql => {
    if (!await can("retention", sql) || !await can(required, sql)) return false;
    const [client] = await sql<{ name: string; phone: string; muted: boolean }[]>`
      select c.name, c.phone, coalesce(p.do_not_contact, false) as muted
      from glow.clients c left join glow.retention_preferences p on p.client_id = c.id where c.id = ${clientId}`;
    if (!client || client.muted || !messageHref({ ...client, channel }, "check")) return false;
    const [touch] = await sql`insert into glow.retention_touches (id, client_id, template_key, channel, source_visit_id, campaign_id)
      select ${id}, ${clientId}, ${key}, ${channel}, ${visitId || null}::uuid, ${campaignId || null}::uuid
      where (${required} <> 'followup' or exists (
        select from glow.retention_care_due(glow.business_date()) where client_id = ${clientId} and visit_id = ${visitId || null} and kind = ${key}
      )) and (${required} <> 'campaigns' or exists (
        select from glow.retention_campaign_members m join glow.retention_campaigns c on c.id = m.campaign_id
        where m.client_id = ${clientId} and c.id = ${campaignId || null} and c.closed_on is null
      )) on conflict do nothing returning id`;
    if (touch) return true;
    const [repeat] = await sql`select from glow.retention_touches where client_id = ${clientId} and id = ${id}`;
    return !!repeat;
  });
  if (!saved) return { error: unavailable };
  refresh(clientId);
  return { error: "" };
}
