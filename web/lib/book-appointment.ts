import { addDays } from "../features/schedule/time";
import { scheduleAppointments } from "../features/schedule/data";
import { InputError } from "./practice";
import { can } from "./features";
import type { TransactionSql } from "postgres";
import { readBookingDetails } from "../features/schedule/booking";

export async function insertAppointment(sql: TransactionSql, form: FormData, input: {
  clientId: string; serviceId: string | null; stepId?: string; day: string; time: string;
}) {
  if (await can("growthTools", sql)) {
    const [active] = await sql`select id from glow.clients where id = ${input.clientId} and archived_at is null for share`;
    if (!active) throw new InputError("Выберите клиента из активного списка. Запись из архива можно восстановить.");
  }
  const { durationMinutes } = await readBookingDetails(sql, form, input);
  const values = {
    client_id: input.clientId, service_id: input.serviceId, plan_step_id: input.stepId ?? null,
    scheduled_on: input.day, scheduled_at: input.time,
    ...(durationMinutes === null ? {} : { duration_minutes: durationMinutes }),
  };
  const [created] = await sql<{ id: string }[]>`insert into glow.appointments ${sql(values)} returning id`;
  return created.id;
}

export async function bookingTimes(sql: TransactionSql, day: string) {
  const rows = await scheduleAppointments(sql, addDays(day, -1), addDays(day, 1));
  return rows.map(({ id, date, time, minutes }) => ({ id, date, time, minutes }));
}
