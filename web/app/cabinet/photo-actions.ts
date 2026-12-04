"use server";

import { isPhotoType, photoUploadUrl, storeThumbnail } from "../../lib/photos";
import { photoLimit, photoLabels, type Photo, type PhotoKind } from "../../lib/photo-metadata";
import { identifier } from "../../lib/practice";
import { inCabinet } from "../../lib/session";

export async function reservePhoto(appointmentId: string, id: string, kind: PhotoKind, angle: string, type: string, size: number) {
  if (typeof appointmentId !== "string" || typeof id !== "string" || !identifier(appointmentId) || !identifier(id)) {
    return { error: "Запись не найдена." };
  }
  if (!Object.hasOwn(photoLabels, kind) || typeof angle !== "string" || angle.length > 80 ||
      !Number.isInteger(size) || size < 16 || size > photoLimit || !isPhotoType(type)) {
    return { error: "Выберите JPEG, PNG или WebP размером до 12 МБ." };
  }
  const row = await inCabinet(async sql => {
    await sql`select glow.lock_cabinet()`;
    await sql`
      insert into glow.photos (id, client_id, appointment_id, visit_id, kind, angle, content_type, byte_size, uploaded_at)
      select ${id}, a.client_id, a.id, v.id, ${kind}, ${angle}, ${type}, ${size}, null
      from glow.appointments a left join glow.visits v on v.appointment_id = a.id
      where a.id = ${appointmentId} on conflict (id) do nothing`;
    const [reserved] = await sql<{ object_key: string; ready: boolean }[]>`
      select object_key, uploaded_at is not null as ready from glow.photos
      where id = ${id} and appointment_id = ${appointmentId} and content_type = ${type}
        and byte_size = ${size} and kind = ${kind} and angle = ${angle}`;
    return reserved;
  });
  if (!row) return { error: "Запись или фото не найдены." };
  if (row.ready) return { ready: true };
  return { upload: await photoUploadUrl(row.object_key, type, size) };
}

export async function finishPhoto(appointmentId: string, id: string): Promise<{ photo: Photo; error?: never } | { error: string; photo?: never }> {
  if (typeof appointmentId !== "string" || typeof id !== "string" || !identifier(appointmentId) || !identifier(id)) {
    return { error: "Фото не найдено." };
  }
  const result = await inCabinet(async sql => {
    const [row] = await sql<{ object_key: string; thumbnail_key: string; content_type: string; byte_size: number; prepared: boolean }[]>`
      select object_key, thumbnail_key, content_type, byte_size, thumbnail_prepared_at is not null as prepared
      from glow.photos where id = ${id} and appointment_id = ${appointmentId} for update`;
    if (!row) return { error: "Фото не найдено." };
    const hash = row.prepared ? null : await storeThumbnail(row.object_key, row.thumbnail_key, row.content_type, row.byte_size);
    if (!row.prepared && !hash) {
      return { error: "Не удалось обработать фото. Выберите JPEG, PNG или WebP до 40 Мп и 12 МБ." };
    }
    const [photo] = await sql<Photo[]>`
      update glow.photos p set uploaded_at = coalesce(p.uploaded_at, now()),
        thumbnail_prepared_at = coalesce(p.thumbnail_prepared_at, now()),
        thumb_hash = coalesce(p.thumb_hash, ${hash}),
        visit_id = (select id from glow.visits where appointment_id = p.appointment_id)
      where p.id = ${id} and p.appointment_id = ${appointmentId}
      returning p.id, p.kind, p.angle, p.thumb_hash as "thumbHash"`;
    return { photo };
  });
  return result ?? { error: "Фото не найдено." };
}
