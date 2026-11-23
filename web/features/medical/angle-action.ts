"use server";

import { can } from "../../lib/features";
import { field, InputError, mutate, type FormState } from "../../lib/practice";
import { normalAngle, requiredAngles } from "./angle-data";

export async function saveAngles(serviceId: string, _: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("coursePhotos", sql))) throw new InputError("Настройки фото недоступны.");
    const values = field(data, "angles", 800)
      .split("\n")
      .map((s) => s.trim())
      .filter(Boolean);
    if (
      values.length > 8 ||
      values.some((v) => v.length > 80) ||
      new Set(values.map(normalAngle)).size !== values.length
    )
      throw new InputError("Укажите до восьми разных ракурсов, до 80 знаков каждый.");
    const old = await requiredAngles(sql, serviceId);
    if (old.join("\n") !== field(data, "original", 800) && old.join("\n") !== values.join("\n"))
      throw new InputError("Список изменился. Обновите страницу.");
    await sql`insert into glow.medical_service_angles(service_id,angles) values(${serviceId},${values}::text[])
      on conflict(cabinet_id,service_id) do update set angles=excluded.angles`;
    return "/cabinet/settings/services?service=" + serviceId + "#medical-angles";
  });
}
