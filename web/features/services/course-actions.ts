"use server";

import { can, features } from "../../lib/features";
import { workHours } from "../schedule/data";
import { addDays, scheduleFor } from "../schedule/time";
import {
  dayField,
  field,
  formId,
  InputError,
  mutate,
  paymentMethod,
  validDay,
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
    const start = dayField(data, "start")!;
    const amount = whole(data, "prepaid", { optional: true, label: "Предоплата" });
    const details = {start,amount,method:amount ? paymentMethod(data) : null};
    const [old] = await sql`select client_id, service_id, request_details=${sql.json(details)}::jsonb as matches
      from glow.service_courses where plan_id=${key}`;
    if (old) {
      if (old.client_id !== client || old.service_id !== service || !old.matches) throw new InputError("Курс уже создан с другими данными. Проверьте дату и предоплату в карточке.");
      return path;
    }
    const [p] =
      await sql`select s.name,p.course_count,p.interval_days,coalesce(p.course_price_sum,${features.plannedPrices.ready ? sql`glow.service_price_on(s.id,glow.business_date())` : sql`s.price_sum`}) as price
      from glow.service_passports p join glow.services s on s.id=p.service_id where s.id=${service} and p.course_count is not null`;
    if (!p || p.price === null) throw new InputError("Укажите в паспорте число процедур, интервал и цену.");

    if (amount > Number(p.price) * p.course_count)
      throw new InputError("Предоплата больше стоимости всего курса.");
    const active = await sql`select 1 from glow.service_courses c join glow.plans p on p.id=c.plan_id
      where c.client_id=${client} and c.service_id=${service} and p.status='active'`;
    if (active.length) throw new InputError("У клиентки уже есть активный курс этой услуги.");
    const rules = await workHours(start, undefined, sql);
    let day = start;
    const steps = [];
    for (let position = 1; position <= p.course_count; position++) {
      if (position > 1) day = addDays(day, p.interval_days);
      while (validDay(day) && scheduleFor(day, rules).off) {
        const exception = rules.exceptions.find(row => row.start <= day && day <= row.end);
        day = addDays(exception?.end ?? day, 1);
      }
      if (!validDay(day)) throw new InputError("Даты курса выходят за допустимый период.");
      steps.push({ client_id: client, plan_id: key, service_id: service, position, window_from: day,
        window_to: day, estimate_sum: p.price, status: "agreed" });
    }
    const [plan] = await sql`insert into glow.plans (id,client_id,name)
      values(${key},${client},left(${"Курс · " + p.name},160))
      on conflict (id) do nothing returning id`;
    if (!plan) throw new InputError("Обновите форму курса.");
    await sql`insert into glow.plan_steps ${sql(steps)}`;
    let payment: string | null = null;
    if (amount) {
      await sql`select set_config('glow.profit_due','deposit',true)`;
      const [paid] =
        await sql`select glow.record_payment(${client},glow.business_date(),${amount},${paymentMethod(data)},
        'receipt',${key},null,'Предоплата за курс') as id`;
      await sql`select set_config('glow.profit_due','',true)`;
      payment = paid.id;
    }
    await sql`insert into glow.service_courses(client_id,plan_id,service_id,payment_id,request_details)
      values(${client},${key},${service},${payment},${sql.json(details)})`;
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
