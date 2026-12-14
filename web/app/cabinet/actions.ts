"use server";

import { createHash } from "node:crypto";

import { readBookingDetails } from "../../features/schedule/booking";
import { bookingCatalog } from "../../features/services";
import { matchBookingService } from "../../features/services/booking-match";
import { can } from "../../lib/features";
import { bookingTimes, insertAppointment } from "../../lib/book-appointment";

import { cabinet, validDay, dateWindow, dayField, field, formId, InputError, mutate, serviceByName, timeField, type FormState } from "../../lib/practice";

function clientPhone(data: FormData) {
  const phone = field(data, "phone", 64);
  if (phone && (!/^[+\d\s()\-]+$/.test(phone) || !/^\d{5,15}$/.test(phone.replace(/\D/g, "")))) {
    throw new InputError("Проверьте телефон. Нужно от 5 до 15 цифр. Допустимы «+», пробелы, скобки и дефисы.");
  }
  return phone;
}

export async function quickAppointment(_: FormState, data: FormData) {
  return mutate(async sql => {
    const existingId = formId(data, "clientId", false);
    const name = field(data, "name", 160);
    const serviceName = field(data, "service", 160);
    const day = dayField(data, "day");
    const time = timeField(data, "time");
    if ((!existingId && !name) || (existingId && name)) {
      throw new InputError("Введите имя нового клиента или выберите клиента из списка.");
    }

    const key = formId(data, "bookingKey", false);
    if (!key) throw new InputError("Форма записи устарела. Откройте её ещё раз.");
    const duration = field(data, "durationMinutes", 16);
    const phone = existingId ? "" : clientPhone(data);
    const request = [existingId, name, serviceName, day, time, duration];
    if (phone) request.push(phone.replace(/\D/g, ""));
    const hash = createHash("sha256").update(JSON.stringify(request)).digest("hex");
    const receipt = (id: string) => `/cabinet?day=${day}&booked=${id}`;
    const [previous] = await sql<{ id: string; booking_request_hash: string }[]>`
      select id, booking_request_hash from glow.appointments where booking_request_key = ${key}`;
    if (previous) {
      if (previous.booking_request_hash !== hash) {
        throw new InputError("Запись из этой формы уже сохранена. Откройте новую форму.");
      }
      return receipt(previous.id);
    }

    let clientId = existingId;
    // Тот же человек дважды — частая ошибка (находка T3-09): новый клиент с таким же именем — только с подтверждением.
    if (!clientId && data.get("confirmNew") !== "on") {
      const archive = await can("growthTools", sql);
      const [same] = await sql`select 1 from glow.clients where lower(btrim(regexp_replace(name, '[[:space:]]+', ' ', 'g'))) = lower(${name.replace(/\s+/g, " ")})
        ${archive ? sql`and archived_at is null` : sql``} limit 1`;
      if (same) throw new InputError("Клиент с таким именем уже есть. Выберите его из списка или отметьте, что это другой человек.");
    }
    if (!clientId) {
      const [created] = await sql<{ id: string }[]>`insert into glow.clients (name, phone) values (${name}, ${phone}) returning id`;
      clientId = created.id;
    }
    const matched = serviceName && matchBookingService(await bookingCatalog(sql), serviceName);
    const service = matched ? matched.id : await serviceByName(sql, serviceName);
    const booked = await insertAppointment(sql, data, {
      clientId: clientId!, serviceId: service, day: day!, time, request: { key, hash },
    });
    return receipt(booked);
  });
}

export async function saveClient(clientId: string | null, _: FormState, data: FormData) {
  return mutate(async sql => {
    const name = field(data, "name", 160, true);
    const phone = clientPhone(data);
    const source = field(data, "source", 160);
    const contraindications = field(data, "contraindications");
    const notes = field(data, "notes");

    if (!clientId) {
      const [created] = await sql<{ id: string }[]>`
        insert into glow.clients (name, phone, source, contraindications, notes)
        values (${name}, ${phone}, ${source}, ${contraindications}, ${notes}) returning id`;
      return `/cabinet/clients/${created.id}`;
    }
    const [updated] = await sql`update glow.clients set name = ${name}, phone = ${phone}, source = ${source},
      contraindications = ${contraindications}, notes = ${notes} where id = ${clientId} returning id`;
    if (!updated) throw new InputError("Клиент не найден.");
    return `/cabinet/clients/${clientId}`;
  });
}

export async function reschedule(id: string, originalDay: string, originalTime: string, _: FormState, data: FormData) {
  return mutate(async sql => {
    const day = dayField(data, "day");
    const time = timeField(data, "time");
    const [before] = await sql<{ client_id: string; service_id: string | null; day: string; time: string }[]>`
      select client_id, service_id, scheduled_on::text as day, to_char(scheduled_at, 'HH24:MI') as time from glow.appointments where id = ${id}`;
    if (!before) throw new InputError("Запись не найдена.");
    if (originalDay !== before.day || originalTime !== before.time) {
      if (before.day === day && before.time === time) return `/cabinet?day=${day}`;
      throw new InputError(`Запись уже перенесли на ${before.day.split("-").reverse().join(".")} в ${before.time}. Обновите страницу перед новым переносом.`);
    }
    const details = data.get("durationMinutes") ? await readBookingDetails(sql, data, { day: day!, time, serviceId: before.service_id }) : null;
    const duration = details?.durationMinutes;
    const [updated] = await sql`update glow.appointments a set scheduled_on = ${day}, scheduled_at = ${time}
      ${duration ? sql`, duration_minutes = ${duration}` : sql``}
      where a.id = ${id} and a.status = 'booked' and not exists (select from glow.visits where appointment_id = a.id) returning id`;
    if (!updated) throw new InputError("Можно перенести только незавершённую запись.");
    // След переноса в истории клиента (находка T1 № 7): заметка «было → стало».
    if (before.day !== day || before.time !== time) {
      const word = (value: string) => new Date(value + "T00:00:00Z").toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "UTC" });
      await sql`insert into glow.client_notes (client_id, body)
        values (${before.client_id}, ${`Запись перенесена: ${word(before.day)}, ${before.time} → ${word(day!)}, ${time}`})`;
    }
    return `/cabinet?day=${day}`;
  });
}

/** Отменить запись или отметить «не пришла» (и вернуть обратно). Завершённую запись не трогаем.
    Запись остаётся в истории со статусом; шаг плана, если был, снова ждёт записи. */
export async function setAppointmentStatus(id: string, status: "booked" | "cancelled" | "no_show", _: FormState, __: FormData) {
  return mutate(async sql => {
    if (!["booked", "cancelled", "no_show"].includes(status)) throw new InputError("Неизвестный статус записи.");
    const [row] = await sql<{ day: string; step: string | null }[]>`
      select a.scheduled_on::text as day, a.plan_step_id as step from glow.appointments a
      where a.id = ${id} and not exists (select from glow.visits where appointment_id = a.id)`;
    if (!row) throw new InputError("Завершённую запись отменить нельзя.");
    if (status !== "booked" && row.step) {
      await sql`update glow.plan_steps set status = 'agreed' where id = ${row.step} and status = 'booked'`;
      await sql`update glow.appointments set plan_step_id = null where id = ${id}`;
    }
    await sql`update glow.appointments set status = ${status} where id = ${id}`;
    return `/cabinet/appointments/${id}`;
  });
}

export async function addAgreement(clientId: string, _: FormState, data: FormData) {
  return mutate(async sql => {
    const note = field(data, "note", 1000, true);
    const { from, to } = dateWindow(data);
    await sql`insert into glow.agreements (client_id, note, window_from, window_to)
      values (${clientId}, ${note}, ${from}, ${to})`;
    return `/cabinet/clients/${clientId}#agreements`;
  });
}

export async function resolveAgreement(id: string, day: string) {
  await mutate(async sql => {
    const [updated] = await sql`update glow.agreements set resolved_on = glow.business_date()
      where id = ${id} and resolved_on is null returning id`;
    if (!updated) return `/cabinet?day=${day}`;
    return `/cabinet?day=${day}#agreements`;
  });
}

export async function moveTimes(day: string) {
  if (!validDay(day)) return [];
  return cabinet(sql => bookingTimes(sql, day));
}
