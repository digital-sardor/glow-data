"use server";

import { can } from "../../lib/features";
import { dateWindow, dayField, field, formId, InputError, mutate, timeField, whole, type FormState } from "../../lib/practice";
import { bookGroup } from "./group-booking";

export async function saveGroup(clientId: string, _: FormState, data: FormData) {
  return mutate(async sql => {
    if (!await can("courseBooking", sql)) throw new InputError("Запись курса недоступна.");
    const choice = field(data, "bookingKind", 16, true);
    if (choice !== "plan" && choice !== "service") throw new InputError("Выберите, что записать.");
    const planId = choice === "plan" ? formId(data, "planId") : null;
    const serviceId = choice === "service" ? formId(data, "serviceId") : null;
    await bookGroup(sql, {
      clientId, requestKey: formId(data, "requestKey")!, planId, serviceId,
      first: dayField(data, "first")!, time: timeField(data, "time"),
      count: planId ? 0 : whole(data, "count", { min: 1, max: 12, label: "Число процедур" }),
      every: whole(data, "every", { min: 1, max: 365, label: "Интервал" }),
      minutes: whole(data, "durationMinutes", { min: 1, max: 1440, optional: true, label: "Длительность" }),
    });
    return `/cabinet/clients/${clientId}#schedule-course`;
  });
}

export async function addWaiting(clientId: string, _: FormState, data: FormData) {
  return mutate(async sql => {
    if (!await can("waitlist", sql)) throw new InputError("Лист ожидания недоступен.");
    const { from, to } = dateWindow(data);
    const minutes = whole(data, "minutes", { min: 1, max: 720, label: "Длительность" });
    const note = field(data, "note", 240);
    await sql`insert into glow.schedule_waitlist (client_id, earliest_on, latest_on, minutes, note)
      values (${clientId}, ${from}, ${to}, ${minutes}, ${note})`;
    return `/cabinet/clients/${clientId}#schedule-waiting`;
  });
}

export async function endWaiting(id: string, from: "today" | "client", _: FormState, data: FormData) {
  return mutate(async sql => {
    if (!await can("waitlist", sql)) throw new InputError("Лист ожидания недоступен.");
    const [entry] = await sql<{ client_id: string }[]>`
      update glow.schedule_waitlist set resolved_at = coalesce(resolved_at, now()) where id = ${id} returning client_id`;
    if (!entry) throw new InputError("Запись в листе ожидания не найдена.");
    if (from === "client") return `/cabinet/clients/${entry.client_id}#schedule-waiting`;
    const date = dayField(data, "day")!;
    return `/cabinet?day=${date}#schedule-waitlist`;
  });
}
