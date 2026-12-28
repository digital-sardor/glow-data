"use server";

import { can } from "../../lib/features";
import { dateWindow, field, formId, InputError, mutate, timeField, type FormState } from "../../lib/practice";
import { addDays, type Workday } from "./time";

const settings = "/cabinet/settings#schedule-work";
const clock = /^([01]\d|2[0-3]):[0-5]\d$/;

function weeklyRules(data: FormData): Workday[] {
  const raw = field(data, "workdays", 1400, true);
  let value: unknown;
  try { value = JSON.parse(raw); } catch { throw new InputError("Проверьте рабочие дни."); }
  if (!Array.isArray(value) || value.length < 1 || value.length > 7) throw new InputError("Выберите от одного до семи рабочих дней.");
  const days = new Set<number>();
  return value.map(row => {
    if (!row || !Number.isInteger(row.weekday) || row.weekday < 0 || row.weekday > 6 || days.has(row.weekday)) {
      throw new InputError("Каждый рабочий день укажите один раз.");
    }
    if (typeof row.from !== "string" || typeof row.to !== "string" || !clock.test(row.from) || !clock.test(row.to) || row.from >= row.to) {
      throw new InputError("Конец рабочего дня должен быть позже начала.");
    }
    days.add(row.weekday);
    return { weekday: row.weekday, from: row.from, to: row.to };
  });
}

export async function saveWorkweek(_: FormState, data: FormData) {
  return mutate(async sql => {
    if (!await can("schedule", sql)) throw new InputError("График сейчас недоступен.");
    const days = weeklyRules(data);
    await sql`delete from glow.schedule_week`;
    await sql`insert into glow.schedule_week ${sql(days.map(day => ({
      weekday: day.weekday, starts_at: day.from, ends_at: day.to,
    })))}`;
    return settings;
  });
}

export async function addException(_: FormState, data: FormData) {
  return mutate(async sql => {
    if (!await can("schedule", sql)) throw new InputError("График сейчас недоступен.");
    const { from, to } = dateWindow(data);
    if (!from || !to || to > addDays(from, 365)) throw new InputError("Укажите период до 366 дней.");
    const kind = field(data, "kind", 12, true);
    if (!["off", "vacation", "hours"].includes(kind)) throw new InputError("Выберите тип исключения.");
    const startsAt = kind === "hours" ? timeField(data, "startsAt") : null;
    const endsAt = kind === "hours" ? timeField(data, "endsAt") : null;
    if (startsAt && endsAt && startsAt >= endsAt) throw new InputError("Конец рабочего дня должен быть позже начала.");
    const [overlap] = await sql`
      select 1 from glow.schedule_exceptions where starts_on <= ${to} and ends_on >= ${from} limit 1`;
    if (overlap) throw new InputError("На эти даты уже есть исключение. Сначала удалите его или укажите другие даты.");
    await sql`insert into glow.schedule_exceptions (starts_on, ends_on, kind, starts_at, ends_at)
      values (${from}, ${to}, ${kind}, ${startsAt}, ${endsAt})`;
    return settings + "-exceptions";
  });
}

export async function removeException(_: FormState, data: FormData) {
  return mutate(async sql => {
    if (!await can("schedule", sql)) throw new InputError("График сейчас недоступен.");
    const id = formId(data, "exception");
    await sql`delete from glow.schedule_exceptions where id = ${id}`;
    return settings + "-exceptions";
  });
}

export async function setConfirmed(id: string, confirm: boolean, revision: number, _: FormState, __: FormData) {
  return mutate(async sql => {
    if (!await can("schedule", sql)) throw new InputError("График сейчас недоступен.");
    const [existing] = await sql`update glow.appointments a
      set confirmed_at = case when ${confirm} then coalesce(confirmed_at, now()) else null end
      where a.id = ${id} and a.schedule_revision = ${revision} and a.status = 'booked' and not exists (
        select from glow.visits v where v.cabinet_id = a.cabinet_id and v.appointment_id = a.id)
      returning a.id`;
    if (!existing) throw new InputError("Запись изменилась. Обновите страницу и проверьте время.");
    return `/cabinet/appointments/${id}`;
  });
}
