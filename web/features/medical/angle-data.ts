import type { TransactionSql } from "postgres";
import { can } from "../../lib/features";
import { InputError } from "../../lib/practice";

export function normalAngle(value: string) {
  return value.trim().toLocaleLowerCase("ru-RU");
}

export async function requiredAngles(sql: TransactionSql, serviceId: string) {
  const [item] = await sql<
    { angles: string[] }[]
  >`select angles from glow.medical_service_angles where service_id=${serviceId}`;
  return item?.angles ?? [];
}

export async function assertRequiredAngles(sql: TransactionSql, appointmentId: string, serviceId: string) {
  if (!(await can("coursePhotos", sql))) return;
  const required = await requiredAngles(sql, serviceId);
  if (!required.length) return;
  const photos = await sql<
    { angle: string }[]
  >`select angle from glow.photos where appointment_id=${appointmentId} and uploaded_at is not null`;
  const taken = new Set(photos.map((p) => normalAngle(p.angle)));
  const missing = required.filter((angle) => !taken.has(normalAngle(angle)));
  if (missing.length) throw new InputError("Для этой услуги добавьте фото: " + missing.join(", ") + ".");
}
