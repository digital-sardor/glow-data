"use server";

import { can } from "../../lib/features";
import { field, formId, InputError, mutate, type FormState } from "../../lib/practice";

const settings = "/cabinet/settings#schedule-workplaces";

export async function saveWorkplace(slot: 1 | 2, _: FormState, data: FormData) {
  return mutate(async sql => {
    if (!await can("workplaces", sql)) throw new InputError("Настройка мест недоступна.");
    const name = field(data, "name", 80, true);
    const address = field(data, "address", 240, true);
    await sql`insert into glow.schedule_workplaces (slot, name, address) values (${slot}, ${name}, ${address})
      on conflict (cabinet_id, slot) do update set name = excluded.name, address = excluded.address`;
    return settings;
  });
}

export async function removeWorkplace(id: string, _: FormState, __: FormData) {
  return mutate(async sql => {
    if (!await can("workplaces", sql)) throw new InputError("Настройка мест недоступна.");
    await sql`delete from glow.schedule_workplaces where id = ${id}`;
    return settings;
  });
}

export async function saveWorkplaceDays(_: FormState, data: FormData) {
  return mutate(async sql => {
    if (!await can("workplaces", sql)) throw new InputError("Настройка мест недоступна.");
    const places = await sql<{ id: string }[]>`select id from glow.schedule_workplaces`;
    const valid = new Set(places.map(place => place.id));
    const assignments = Array.from({ length: 7 }, (_, weekday) => ({ weekday, workplace_id: formId(data, `workplace-${weekday}`, false) }))
      .filter(row => row.workplace_id !== null);
    if (assignments.some(row => !valid.has(row.workplace_id!))) throw new InputError("Выберите сохранённое место работы.");
    await sql`delete from glow.schedule_workplace_days`;
    if (assignments.length) await sql`insert into glow.schedule_workplace_days ${sql(assignments)}`;
    return settings + "-days";
  });
}
