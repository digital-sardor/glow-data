"use server";

import { isPhotoType, photoUploadUrl, storeThumbnail, type ThumbnailSource } from "../../lib/photos";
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

export async function finishPhoto(appointmentId: string, id: string): Promise<{ photo: Photo; error?: never } | { error: string; photo?: never; permanent?: boolean }> {
  if (typeof appointmentId !== "string" || typeof id !== "string" || !identifier(appointmentId) || !identifier(id)) {
    return { error: "Фото не найдено." };
  }
  const row = await inCabinet(async sql => (await sql<ThumbnailSource[]>`
    select object_key, thumbnail_key, content_type, byte_size,
      thumbnail_prepared_at is not null as prepared, thumbnail_failed_at is not null as failed
    from glow.photos where id = ${id} and appointment_id = ${appointmentId}`)[0]);
  if (!row) return { error: "Фото не найдено." };

  const thumbnail = await storeThumbnail(row);
  if (thumbnail.status === "missing") return { error: "Файл ещё недоступен. Повторите загрузку." };
  if (thumbnail.status === "invalid") {
    if (!row.failed) await inCabinet(sql => sql`update glow.photos set thumbnail_failed_at = now()
      where id = ${id} and appointment_id = ${appointmentId}
        and thumbnail_prepared_at is null and thumbnail_failed_at is null`);
    return { error: "Не удалось обработать фото. Выберите JPEG, PNG или WebP до 40 Мп и 12 МБ.", permanent: true };
  }

  const photo = await inCabinet(async sql => {
    // Closing the appointment uses the same lock before attaching its uploaded photos.
    await sql`select glow.lock_cabinet()`;
    const [photo] = await sql<Photo[]>`
      update glow.photos p set uploaded_at = coalesce(p.uploaded_at, now()),
        thumbnail_prepared_at = coalesce(p.thumbnail_prepared_at, now()),
        thumb_hash = coalesce(p.thumb_hash, ${thumbnail.hash}),
        visit_id = (select id from glow.visits where appointment_id = p.appointment_id)
      where p.id = ${id} and p.appointment_id = ${appointmentId} and p.thumbnail_failed_at is null
      returning p.id, p.kind, p.angle, p.thumb_hash as "thumbHash"`;
    return photo;
  });
  return photo ? { photo } : { error: "Фото не найдено." };
}
