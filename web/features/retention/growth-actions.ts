"use server";

import { revalidatePath } from "next/cache";
import { can } from "../../lib/features";
import type { FormState } from "../../lib/practice";
import { inCabinet } from "../../lib/session";
import { field, refresh, unavailable, uuid } from "./form";

export async function saveCare(_: FormState, data: FormData): Promise<FormState> {
  const id = field(data, "serviceId");
  if (!uuid.test(id)) return { error: "Выберите услугу." };
  const saved = await inCabinet(async sql => {
    if (!await can("followup", sql)) return false;
    const [row] = await sql`insert into glow.retention_care_settings (service_id, day_two, day_fourteen, before_repeat)
      select id, ${data.has("dayTwo")}, ${data.has("dayFourteen")}, ${data.has("beforeRepeat")}
      from glow.services where id = ${id}
      on conflict (cabinet_id, service_id) do update set day_two = excluded.day_two,
        day_fourteen = excluded.day_fourteen, before_repeat = excluded.before_repeat returning service_id`;
    return !!row;
  });
  if (!saved) return { error: unavailable };
  refresh();
  revalidatePath("/cabinet/settings");
  return { error: "" };
}

export async function saveOutcome(_: FormState, data: FormData): Promise<FormState> {
  const touch = field(data, "touchId"), appointment = field(data, "appointmentId");
  if (!uuid.test(touch) || (appointment && !uuid.test(appointment))) return { error: "Проверьте запись." };
  const result = await inCabinet(async sql => {
    if (!await can("followup", sql)) return { error: unavailable };
    const [row] = await sql<{ client_id: string }[]>`select client_id from glow.retention_touches where id = ${touch} for update`;
    if (!row) return { error: unavailable };
    if (appointment) {
      const [allowed] = await sql`select from glow.appointments a join glow.retention_touches t on t.client_id = a.client_id
        where a.id = ${appointment} and t.id = ${touch} and a.status = 'booked' and a.created_at >= t.sent_at for update of a`;
      if (!allowed) return { error: "Выберите запись, сделанную после этого сообщения." };
      const [used] = await sql`select from glow.retention_outcomes where appointment_id = ${appointment} and touch_id <> ${touch}`;
      if (used) return { error: "Эта запись уже связана с другим сообщением." };
    }
    await sql`delete from glow.retention_outcomes where touch_id = ${touch}`;
    if (appointment) {
      await sql`insert into glow.retention_outcomes (client_id, touch_id, appointment_id) values (${row.client_id}, ${touch}, ${appointment})`;
    }
    await sql`update glow.retention_touches set answered_at = case when ${data.has("answered")}
      then coalesce(answered_at, now()) else null end where id = ${touch}`;
    return { clientId: row.client_id, error: "" };
  });
  if (!result) return { error: unavailable };
  if (result.clientId) refresh(result.clientId);
  return { error: result.error };
}

export async function saveReferral(_: FormState, data: FormData): Promise<FormState> {
  const client = field(data, "clientId"), referrer = field(data, "referrerId");
  if (!uuid.test(client) || (referrer && !uuid.test(referrer))) return { error: "Проверьте имена." };
  const result = await inCabinet(async sql => {
    if (!await can("referrals", sql)) return unavailable;
    await sql`select glow.lock_cabinet()`;
    const [ownClient] = await sql`select id from glow.clients where id = ${client}`;
    if (!ownClient) return unavailable;
    if (!referrer) {
      await sql`delete from glow.retention_referrals where client_id = ${client}`;
      return "";
    }
    const [ownReferrer] = await sql`select id from glow.clients where id = ${referrer}`;
    if (!ownReferrer) return unavailable;
    const [cycle] = await sql`select from glow.retention_referred(${client}) where client_id = ${referrer}`;
    if (client === referrer || cycle) return "Эта рекомендация замкнёт цепочку. Выберите другую клиентку.";
    await sql`insert into glow.retention_referrals (client_id, referrer_id) values (${client}, ${referrer})
      on conflict (cabinet_id, client_id) do update set referrer_id = excluded.referrer_id`;
    return "";
  });
  if (result !== "") return { error: result ?? unavailable };
  refresh(client);
  return { error: "" };
}

export async function createCampaign(_: FormState, data: FormData): Promise<FormState> {
  const serviceId = field(data, "serviceId"), name = field(data, "name"), months = Number(field(data, "months"));
  if (!uuid.test(serviceId) || !name || [...name].length > 120 || !Number.isInteger(months) || months < 1 || months > 24) {
    return { error: "Укажите название, услугу и от 1 до 24 месяцев." };
  }
  const saved = await inCabinet(async sql => {
    if (!await can("campaigns", sql)) return false;
    const [campaign] = await sql<{ id: string }[]>`
      insert into glow.retention_campaigns (service_id, name, months)
      select id, ${name}, ${months} from glow.services where id = ${serviceId} returning id`;
    if (!campaign) return false;
    await sql`insert into glow.retention_campaign_members (campaign_id, client_id, last_visit_on)
      select ${campaign.id}, client_id, last_visit_on from glow.retention_campaign_candidates(${serviceId}, ${months}, glow.business_date())`;
    return true;
  });
  if (!saved) return { error: unavailable };
  refresh();
  return { error: "" };
}

export async function closeCampaign(_: FormState, data: FormData): Promise<FormState> {
  const id = field(data, "campaignId");
  if (!uuid.test(id)) return { error: "Кампания не найдена." };
  const saved = await inCabinet(async sql => {
    if (!await can("campaigns", sql)) return false;
    const [row] = await sql`update glow.retention_campaigns set closed_on = coalesce(closed_on, glow.business_date()) where id = ${id} returning id`;
    return !!row;
  });
  if (!saved) return { error: unavailable };
  refresh();
  return { error: "" };
}
