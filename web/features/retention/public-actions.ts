"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { can } from "../../lib/features";
import type { FormState } from "../../lib/practice";
import { inCabinet } from "../../lib/session";
import { field, unavailable, uuid } from "./form";
import { publicDigest, publicFeature, withPublicLink, type PublicKind } from "./public-data";

type LinkResult = FormState & { path?: string };

const missingLink = "Ссылка недоступна. Уточните детали у специалиста.";
const kindFrom = (value: string): PublicKind | null => value === "booking" || value === "review" ? value : null;

export async function issueLink(_: LinkResult, data: FormData): Promise<LinkResult> {
  const kind = kindFrom(field(data, "kind"));
  const appointmentId = field(data, "appointmentId");
  const address = field(data, "address"), note = field(data, "note");
  if (!kind || !uuid.test(appointmentId) || [...address].length > 240 || [...note].length > 500) {
    return { error: "Проверьте запись, адрес и памятку." };
  }
  const token = randomBytes(32).toString("hex");
  const hash = publicDigest(token);
  const saved = await inCabinet(async sql => {
    if (!await can(publicFeature[kind], sql)) return false;
    await sql`select glow.lock_cabinet()`;
    const [row] = await sql<{ client_id: string; visit_id: string | null; expires_at: Date; day: string; time: string; service_id: string | null }[]>`
      select a.client_id, v.id as visit_id, a.scheduled_on::text as day, a.scheduled_at::text as time, a.service_id,
        case when ${kind} = 'booking' then least(now() + interval '7 days',
          (a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent')
          else now() + interval '14 days' end as expires_at
      from glow.appointments a left join glow.visits v on v.appointment_id = a.id
      where a.id = ${appointmentId} and (
        (${kind} = 'booking' and a.status = 'booked' and v.id is null and (a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent' > now())
        or (${kind} = 'review' and v.visited_on <= glow.business_date()
          and not exists (select from glow.retention_reviews r where r.visit_id = v.id))
      ) for update of a`;
    if (!row) return false;
    await sql`update glow.retention_public_links set revoked_at = now()
      where appointment_id = ${appointmentId} and kind = ${kind} and revoked_at is null`;
    await sql`insert into glow.retention_public_links (client_id, appointment_id, visit_id, kind, token_hash, expires_at,
      scheduled_on, scheduled_at, service_id, public_address, public_note)
      values (${row.client_id}, ${appointmentId}, ${kind === "review" ? row.visit_id : null}, ${kind}, ${hash}, ${row.expires_at},
        ${kind === "booking" ? row.day : null}, ${kind === "booking" ? row.time : null}, ${kind === "booking" ? row.service_id : null},
        ${kind === "booking" ? address : ""}, ${kind === "booking" ? note : ""})`;
    return true;
  });
  if (!saved) return { error: "Ссылка для этой записи сейчас недоступна." };
  revalidatePath(`/cabinet/appointments/${appointmentId}`);
  return { error: "", path: `/${kind}/${token}` };
}

export async function revokeLink(_: FormState, data: FormData): Promise<FormState> {
  const kind = kindFrom(field(data, "kind")), appointmentId = field(data, "appointmentId");
  if (!kind || !uuid.test(appointmentId)) return { error: "Проверьте запись." };
  const revoked = await inCabinet(async sql => {
    if (!await can(publicFeature[kind], sql)) return false;
    const [row] = await sql`update glow.retention_public_links set revoked_at = now()
      where appointment_id = ${appointmentId} and kind = ${kind} and revoked_at is null returning id`;
    return !!row;
  });
  if (!revoked) return { error: unavailable };
  revalidatePath(`/cabinet/appointments/${appointmentId}`);
  return { error: "" };
}

export async function confirmBooking(_: FormState, data: FormData): Promise<FormState> {
  const token = field(data, "token");
  const confirmed = await withPublicLink(token, "booking", async (sql, link) => {
    const [locked] = await sql`
      select a.id from glow.appointments a join glow.retention_public_links l on l.appointment_id = a.id
      where l.id = ${link.id} and l.revoked_at is null and l.expires_at > now()
        and (a.scheduled_on, a.scheduled_at, a.service_id) is not distinct from (l.scheduled_on, l.scheduled_at, l.service_id)
        and a.status = 'booked' and (a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent' > now()
        and not exists (select from glow.visits v where v.appointment_id = a.id)
      for update of a`;
    if (!locked) return null;
    const [active] = await sql`
      select from glow.retention_public_links where id = ${link.id} and revoked_at is null and expires_at > now() for share`;
    if (!active) return null;
    await sql`update glow.appointments set confirmed_at = coalesce(confirmed_at, now()) where id = ${link.appointment_id}`;
    return link.appointment_id;
  });
  if (!confirmed) return { error: missingLink };
  revalidatePath("/booking/[token]", "page");
  revalidatePath(`/cabinet/appointments/${confirmed}`);
  revalidatePath("/cabinet");
  return { error: "" };
}

export async function submitReview(_: FormState, data: FormData): Promise<FormState> {
  const token = field(data, "token"), rating = Number(field(data, "rating")), body = field(data, "body");
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || [...body].length > 1000) {
    return { error: "Выберите оценку от 1 до 5 и напишите отзыв до 1000 знаков." };
  }
  const submitted = await withPublicLink(token, "review", async (sql, link) => {
    const [allowed] = await sql`
      select v.id from glow.visits v join glow.retention_public_links l on l.visit_id = v.id
      where l.id = ${link.id} and l.revoked_at is null and l.expires_at > now()
        and v.appointment_id = l.appointment_id and v.visited_on <= glow.business_date() for share of l`;
    if (!allowed) return null;
    await sql`insert into glow.retention_reviews (client_id, visit_id, rating, body)
      values (${link.client_id}, ${link.visit_id}, ${rating}, ${body}) on conflict (cabinet_id, visit_id) do nothing`;
    return link.appointment_id;
  });
  if (!submitted) return { error: missingLink };
  revalidatePath("/review/[token]", "page");
  revalidatePath(`/cabinet/appointments/${submitted}`);
  return { error: "" };
}
