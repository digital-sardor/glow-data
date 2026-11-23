"use server";

import { can } from "../../lib/features";
import { formId, field, InputError, mutate, type FormState } from "../../lib/practice";
import { toMilli } from "../stock2/quantity";
import { faceZones } from "./face-zones";
import { mapProducts } from "./face-data";

export async function saveMap(appointmentId: string, _: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("faceMap", sql))) throw new InputError("Карта лица недоступна.");
    const [apt] = await sql`select client_id,status from glow.appointments where id=${appointmentId}`;
    if (!apt || apt.status !== "booked") throw new InputError("Эта запись недоступна для изменений.");
    const id = formId(data, "product");
    const item = (await mapProducts(sql, appointmentId)).find((p) => p.id === id);
    if (!item) throw new InputError("Препарат для этого приёма не найден.");
    const amounts = faceZones.map(({ key }) => {
      try {
        return toMilli(field(data, key, 20) || "0");
      } catch {
        throw new InputError("Введите неотрицательное количество с точностью до тысячной.");
      }
    });
    const sum = amounts.reduce((a, b) => a + b, 0);
    if (item.used !== null && sum > Number(item.used))
      throw new InputError("Сумма по зонам больше расхода на приёме.");
    if (
      item.revision !== formId(data, "revision", false) &&
      !amounts.every((n, i) => n === (item.current?.[i] ?? 0))
    ) {
      throw new InputError("Карта уже изменилась. Обновите страницу.");
    }
    if (sum === 0)
      await sql`delete from glow.medical_face_maps where appointment_id=${appointmentId} and product_id=${item.id}`;
    else
      await sql`insert into glow.medical_face_maps(client_id,appointment_id,product_id,amounts)
      values(${apt.client_id},${appointmentId},${item.id},${amounts}::int[])
      on conflict(cabinet_id,appointment_id,product_id) do update set amounts=excluded.amounts,revision=excluded.revision`;
    return "/cabinet/appointments/" + appointmentId + "#medical-face";
  });
}
