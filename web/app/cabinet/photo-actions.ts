"use server";

import { discardPhotoObjects, incomingPhotoKey, isPhotoType, photoUploadUrl, sealPhotoUpload, type ThumbnailSource } from "../../lib/photos";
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
  return { upload: await photoUploadUrl(incomingPhotoKey(row.object_key), type, size) };
}

export async function finishPhoto(appointmentId: string, id: string): Promise<
  { photo: Photo; error?: never } | { error: string; photo?: never; permanent?: boolean; reupload?: boolean }
> {
  if (typeof appointmentId !== "string" || typeof id !== "string" || !identifier(appointmentId) || !identifier(id)) {
    return { error: "Фото не найдено." };
  }
  const row = await inCabinet(async sql => (await sql<(ThumbnailSource & Photo & { ready: boolean })[]>`
    select object_key, thumbnail_key, content_type, byte_size,
      thumbnail_prepared_at is not null as prepared, thumbnail_failed_at is not null as failed,
      uploaded_at is not null as ready, id, kind, angle, thumb_hash as "thumbHash"
    from glow.photos where id = ${id} and appointment_id = ${appointmentId}`)[0]);
  if (!row) return { error: "Фото не найдено." };
  if (row.ready) return { photo: { id: row.id, kind: row.kind, angle: row.angle, thumbHash: row.thumbHash } };

  // Read the temporary upload once. The browser never receives write access to the saved copy.
  const sealed = await sealPhotoUpload(row);
  if (sealed.status !== "ready") {
    const saved = await inCabinet(async sql => (await sql<Photo[]>`
      select id, kind, angle, thumb_hash as "thumbHash" from glow.photos
      where id = ${id} and appointment_id = ${appointmentId} and uploaded_at is not null`)[0]);
    if (saved) return { photo: saved };
    if (sealed.status === "missing") return { error: "Файл ещё недоступен. Повторите загрузку.", reupload: true };
    return { error: "Не удалось обработать фото. Выберите JPEG, PNG или WebP до 40 Мп и 12 МБ.", permanent: true };
  }

  const result = await inCabinet(async sql => {
    // Closing the appointment uses the same lock before attaching its uploaded photos.
    await sql`select glow.lock_cabinet()`;
    const [saved] = await sql<Photo[]>`
      update glow.photos p set uploaded_at = now(), object_key = ${sealed.originalKey},
        thumbnail_key = ${sealed.thumbnailKey}, thumbnail_prepared_at = now(),
        thumbnail_failed_at = null, thumb_hash = ${sealed.hash},
        visit_id = (select id from glow.visits where appointment_id = p.appointment_id)
      where p.id = ${id} and p.appointment_id = ${appointmentId} and p.uploaded_at is null
        and p.object_key = ${row.object_key}
      returning p.id, p.kind, p.angle, p.thumb_hash as "thumbHash"`;
    if (saved) return { saved, won: true };
    const [winner] = await sql<Photo[]>`select id, kind, angle, thumb_hash as "thumbHash" from glow.photos
      where id = ${id} and appointment_id = ${appointmentId} and uploaded_at is not null`;
    return { saved: winner, won: false };
  });
  // If the transaction threw, the winner is unknown. Cleanup only a confirmed winner or loser.
  if (result?.won) await discardPhotoObjects(incomingPhotoKey(row.object_key), row.object_key, row.thumbnail_key);
  else await discardPhotoObjects(sealed.originalKey, sealed.thumbnailKey);
  return result?.saved ? { photo: result.saved } : { error: "Фото не найдено." };
}
