"use server";

import { can, features } from "../../lib/features";
import {
  dayField,
  field,
  formId,
  InputError,
  mutate,
  paymentMethod,
  whole,
  type FormState,
} from "../../lib/practice";

export async function startCourse(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("courses", sql))) throw new InputError("Курсы недоступны в этом кабинете.");
    const client = formId(data, "client")!,
      service = formId(data, "service")!,
      key = formId(data, "key")!;
    const path = "/cabinet/clients/" + client + "#service-course";
    const [old] = await sql`select client_id,service_id from glow.service_courses where plan_id=${key}`;
    if (old) {
      if (old.client_id !== client || old.service_id !== service) throw new InputError("Обновите форму курса.");
      return path;
    }
    const [p] =
      await sql`select s.name,p.course_count,p.interval_days,coalesce(p.course_price_sum,${features.plannedPrices.ready ? sql`glow.service_price_on(s.id,glow.business_date())` : sql`s.price_sum`}) as price
      from glow.service_passports p join glow.services s on s.id=p.service_id where s.id=${service} and p.course_count is not null`;
    if (!p || p.price === null) throw new InputError("Укажите в паспорте число процедур, интервал и цену.");
    const start = dayField(data, "start")!,
      amount = whole(data, "prepaid", { optional: true, label: "Предоплата" });
    if (amount > Number(p.price) * p.course_count)
      throw new InputError("Предоплата больше стоимости всего курса.");
    const active = await sql`select 1 from glow.service_courses c join glow.plans p on p.id=c.plan_id
      where c.client_id=${client} and c.service_id=${service} and p.status='active'`;
    if (active.length) throw new InputError("У клиентки уже есть активный курс этой услуги.");
    await sql`insert into glow.plans (id,client_id,name) values(${key},${client},left(${"Курс · " + p.name},160))`;
    await sql`insert into glow.plan_steps(client_id,plan_id,service_id,position,window_from,window_to,estimate_sum,status)
      select ${client},${key},${service},i,${start}::date+(i-1)*${p.interval_days}::int,
        ${start}::date+(i-1)*${p.interval_days}::int,${p.price},'agreed' from generate_series(1,${p.course_count}::int) i`;
    let payment: string | null = null;
    if (amount) {
      const [paid] =
        await sql`select glow.record_payment(${client},glow.business_date(),${amount},${paymentMethod(data)},
        'receipt',${key},null,'Предоплата за курс') as id`;
      payment = paid.id;
    }
    await sql`insert into glow.service_courses(client_id,plan_id,service_id,payment_id)
      values(${client},${key},${service},${payment})`;
    return path;
  });
}
export async function saveReminder(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    if (!(await can("visitNotes", sql))) throw new InputError("Заметки недоступны в этом кабинете.");
    const client = formId(data, "client")!;
    await sql`insert into glow.service_client_reminders(client_id,note) values(${client},${field(data, "note")})
      on conflict(cabinet_id,client_id) do update set note=excluded.note`;
    return "/cabinet/clients/" + client + "#service-reminder";
  });
}
