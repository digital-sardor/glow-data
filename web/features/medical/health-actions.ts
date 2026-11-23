"use server";

import { can } from "../../lib/features";
import { dayField, field, formId, InputError, mutate, type FormState } from "../../lib/practice";
import { readHealth } from "./health-data";

export async function saveHealth(clientId: string, _: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("healthForm", sql))) throw new InputError("Анкета недоступна.");
    const existing = await readHealth(sql, clientId);
    if (!existing) throw new InputError("Клиентка не найдена.");
    if (
      existing.revision !== formId(data, "revision", false) ||
      existing.contraindications !== String(data.get("originalContra") ?? "")
    ) {
      throw new InputError("Анкета изменилась. Обновите страницу перед сохранением.");
    }
    await sql`update glow.clients set contraindications=${field(data, "contraindications")} where id=${clientId}`;
    await sql`insert into glow.medical_health (client_id, allergies, medications, conditions)
      values (${clientId},${field(data, "allergies")},${field(data, "medications")},${field(data, "conditions")})
      on conflict (cabinet_id,client_id) do update set allergies=excluded.allergies, medications=excluded.medications,
        conditions=excluded.conditions, reviewed_on=excluded.reviewed_on, revision=excluded.revision`;
    return "/cabinet/clients/" + clientId + "#medical-health";
  });
}

export async function saveObservation(clientId: string, _: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("healthForm", sql)) || !(await can("batchReactions", sql)))
      throw new InputError("Журнал недоступен.");
    const movement = formId(data, "movement");
    const [use] =
      await sql`select id from glow.stock_movements where id=${movement} and client_id=${clientId}`;
    if (!use) throw new InputError("Списание у этой клиентки не найдено.");
    await sql`select glow.stock2_react(${movement},${dayField(data, "day")},${field(data, "note", 1000, true)},${formId(data, "key")})`;
    return "/cabinet/clients/" + clientId + "#medical-health";
  });
}
