"use server";

import { can } from "../../lib/features";
import {
  businessClock,
  dayField,
  field,
  formId,
  InputError,
  mutate,
  whole,
  type FormState,
} from "../../lib/practice";
import { cashDay } from "../profit/cash";
import { dayUrl, openBookings } from "./bookings";

export async function countCash(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    const day = dayField(data, "day")!;
    if (!(await can("closeDay", sql)) || day > (await businessClock(sql)).day)
      throw new InputError("Сверка на эту дату недоступна.");
    const opening = whole(data, "opening"),
      counted = whole(data, "counted"),
      key = formId(data, "key");
    const cash = await cashDay(sql, day);
    await sql`insert into glow.cash_checks(checked_on,opening_sum,expected_sum,counted_sum,request_key)
      values(${day},${opening},${opening + cash.movement},${counted},${key}) on conflict(cabinet_id,request_key) do nothing`;
    return dayUrl(day, "day-close");
  });
}

export async function reviewReminder(_: FormState, data: FormData) {
  return mutate(async (sql) => {
    const day = dayField(data, "day")!,
      id = formId(data, "appointment");
    if (!(await can("closeDay", sql)) || day !== (await businessClock(sql)).day)
      throw new InputError("Обновите план на сегодня.");
    const row = (await openBookings(sql, day)).find(
      (item) => item.id === id && item.date > day && item.mayContact,
    );
    if (!row || row.time !== field(data, "time", 5, true))
      throw new InputError("Запись изменилась. Обновите план дня.");
    await sql`insert into glow.dayplan_reminders (client_id,appointment_id,scheduled_on,scheduled_at)
      select client_id,id,scheduled_on,scheduled_at from glow.appointments where id=${id}
      on conflict do nothing`;
    return dayUrl(day, "day-close");
  });
}
