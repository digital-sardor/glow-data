"use server";

import { isPhotoType, photoUploadUrl, confirmPhotoObject } from "../../lib/photos";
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

export async function finishPhoto(appointmentId: string, id: string) {
  if (typeof appointmentId !== "string" || typeof id !== "string" || !identifier(appointmentId) || !identifier(id)) {
    return { error: "Фото не найдено." };
  }
  const photo = await inCabinet(async sql => {
    const [row] = await sql<(Photo & { object_key: string; content_type: string; byte_size: number; ready: boolean })[]>`
      select id, kind, angle, object_key, content_type, byte_size, uploaded_at is not null as ready from glow.photos
      where id = ${id} and appointment_id = ${appointmentId}`;
    return row;
  });
  if (!photo) return { error: "Фото не найдено." };
  if (!photo.ready && !(await confirmPhotoObject(photo.object_key, photo.content_type, photo.byte_size))) {
    return { error: "Хранилище не подтвердило фото. Проверьте файл и повторите загрузку." };
  }
  const saved = await inCabinet(async sql => {
    await sql`select glow.lock_cabinet()`;
    const [result] = await sql<Photo[]>`
      update glow.photos p set uploaded_at = coalesce(p.uploaded_at, now()),
        visit_id = (select id from glow.visits where appointment_id = p.appointment_id)
      where p.id = ${id} and p.appointment_id = ${appointmentId}
      returning p.id, p.kind, p.angle`;
    return result;
  });
  return saved ? { photo: saved } : { error: "Фото не найдено." };
}
