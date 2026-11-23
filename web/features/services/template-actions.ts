"use server";

import { can } from "../../lib/features";
import { dayField, field, formId, InputError, mutate, whole, type FormState } from "../../lib/practice";
import { catalogPath } from "./catalog-values";
import type { ProtocolField, TimerStep } from "./template-types";

function labels(data: FormData, key: string, limit: number) {
  const labels = data.getAll(key).map((v) => String(v).trim());
  if (labels.length > limit || labels.some((s) => !s || s.length > 80))
    throw new InputError("Проверьте названия строк.");
  if (new Set(labels.map((s) => s.toLowerCase())).size !== labels.length)
    throw new InputError("Названия строк должны различаться.");
  return labels;
}
export async function saveTemplate(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    const service = formId(data, "id")!,
      mode = field(data, "mode", 16, true);
    if (mode === "protocols" && (await can("protocols", sql))) {
      const items: ProtocolField[] = labels(data, "label", 16).map((label, i) => {
        const kind = field(data, "kind" + i, 10, true);
        if (kind !== "text" && kind !== "number" && kind !== "choice") throw new InputError("Выберите тип поля.");
        return { label, kind, required: data.get("required" + i) === "on" };
      });
      await sql`insert into glow.service_templates(service_id,fields) values(${service},${sql.json(items)})
        on conflict(cabinet_id,service_id) do update set fields=excluded.fields,revision=gen_random_uuid()`;
    } else if (mode === "timers" && (await can("timers", sql))) {
      const items: TimerStep[] = labels(data, "label", 12).map((label, i) => ({
        label,
        minutes: whole(data, "minutes" + i, { min: 1, max: 720, label: "Длительность таймера" }),
      }));
      await sql`insert into glow.service_templates(service_id,timers) values(${service},${sql.json(items)})
        on conflict(cabinet_id,service_id) do update set timers=excluded.timers`;
    } else throw new InputError("Эта настройка недоступна в вашем кабинете.");
    return catalogPath + "?service=" + service + "#" + mode;
  });
}

export async function schedulePrice(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("plannedPrices", sql))) throw new InputError("Планирование цен недоступно.");
    const service = formId(data, "id")!,
      day = dayField(data, "effective")!;
    const [info] =
      await sql`select glow.business_date()::text as today,glow.service_price_on(${service},${day}::date-1) as prev,
      (select price_sum from glow.service_prices where service_id=${service} and effective_on>${day} order by effective_on limit 1) as next`;
    if (day <= info.today) throw new InputError("Выберите будущую дату повышения.");
    if (data.get("cancel") === "1") {
      await sql`delete from glow.service_prices where service_id=${service} and effective_on=${day}`;
    } else {
      const price = whole(data, "price", { min: 1, label: "Новая цена" });
      if (info.prev === null) throw new InputError("Сначала укажите разовую цену услуги.");
      if (price <= Number(info.prev) || (info.next !== null && price >= Number(info.next)))
        throw new InputError(
          "Новая цена должна быть выше предыдущей и ниже следующего запланированного повышения.",
        );
      await sql`insert into glow.service_prices(service_id,effective_on,price_sum) values(${service},${day},${price})
        on conflict(cabinet_id,service_id,effective_on) do update set price_sum=excluded.price_sum`;
    }
    return catalogPath + "?service=" + service + "#plannedPrices";
  });
}
