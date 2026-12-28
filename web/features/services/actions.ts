"use server";

import { basePriceAfterEdit } from "./prices";
import { can, type FeatureKey } from "../../lib/features";
import { field, formId, InputError, mutate, whole, type FormState } from "../../lib/practice";
import type { TransactionSql } from "postgres";
import { editVersion } from "../../lib/edit-version";
import { readServices } from "./index";
import { catalogPath } from "./catalog-values";
import { insertSet } from "./starters";

async function requireAccess(sql: TransactionSql, key: FeatureKey) {
  if (!(await can(key, sql))) throw new InputError("Эта функция недоступна в вашем кабинете.");
}
function integer(data: FormData, key: string, label: string, min: number, max: number) {
  return field(data, key, 16) === "" ? null : whole(data, key, { label, min, max });
}

export async function saveService(version: string | null, _: FormState, data: FormData) {
  return mutate(async (sql) => {
    await requireAccess(sql, "services");
    let id = formId(data, "id", false);
    const name = field(data, "name", 160, true);
    const price = integer(data, "price", "Цена", 0, 1000000000);
    const minutes = integer(data, "minutes", "Длительность", 1, 1440);
    if (id) {
      const [current] = await readServices(sql,id);
      if (!current || editVersion(current)!==version)
        throw new InputError("Услуга изменилась. Обновите страницу и сверьте цену и длительность.");
      const basePrice = await basePriceAfterEdit(sql, id, price);
      const changed =
        await sql`update glow.services set name=${name},price_sum=${basePrice},minutes=${minutes} where id=${id} returning id`;
      if (!changed.length) throw new InputError("Услуга не найдена.");
    } else {
      const [row] =
        await sql`insert into glow.services (name,price_sum,minutes) values (${name},${price},${minutes}) returning id`;
      id = row.id as string;
    }
    if (data.has("passport")) {
      await requireAccess(sql, "servicePassport");
      const from = integer(data, "repeatFrom", "Начало цикла", 1, 3650);
      const to = integer(data, "repeatTo", "Конец цикла", 1, 3650);
      if ((from === null) !== (to === null) || (from !== null && to !== null && from > to))
        throw new InputError("Укажите обе границы цикла, от меньшей к большей.");
      const count = integer(data, "courseCount", "Процедур в курсе", 2, 100);
      const interval = integer(data, "interval", "Интервал", 1, 3650);
      if ((count === null) !== (interval === null))
        throw new InputError("Укажите число процедур и интервал между ними.");
      const product = formId(data, "product", false);
      const norm = product ? whole(data, "norm", { label: "Норма", min: 1, max: 100000000 }) : null;
      const buffer = integer(data, "buffer", "Запас времени", 0, 1440) ?? 0;
      const control = integer(data, "control", "Контрольный визит", 1, 3650);
      const coursePrice = integer(data, "coursePrice", "Цена в курсе", 0, 1000000000);
      const before = field(data, "before");
      const after = field(data, "after");
      await sql`insert into glow.service_passports (service_id,repeat_from_days,repeat_to_days,course_count,interval_days,
        buffer_minutes,control_days,course_price_sum,product_id,norm_milli,before_note,after_note)
        values (${id},${from},${to},${count},${interval},${buffer},${control},${coursePrice},${product},${norm},${before},${after})
        on conflict (cabinet_id,service_id) do update set
        repeat_from_days=excluded.repeat_from_days,repeat_to_days=excluded.repeat_to_days,course_count=excluded.course_count,
        interval_days=excluded.interval_days,buffer_minutes=excluded.buffer_minutes,control_days=excluded.control_days,
        course_price_sum=excluded.course_price_sum,product_id=excluded.product_id,norm_milli=excluded.norm_milli,
        before_note=excluded.before_note,after_note=excluded.after_note`;
    }
    return catalogPath;
  });
}

export async function addStarterSet(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    await requireAccess(sql, "services");
    const key = field(data, "speciality", 20, true);
    await insertSet(sql, key);
    return catalogPath;
  });
}
