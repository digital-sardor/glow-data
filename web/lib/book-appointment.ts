import type { TransactionSql } from "postgres";
import { readBookingDetails } from "../features/schedule/booking";

export async function insertAppointment(sql: TransactionSql, form: FormData, input: {
  clientId: string; serviceId: string | null; stepId?: string; day: string; time: string;
}) {
  const { durationMinutes } = await readBookingDetails(sql, form, input);
  const values = {
    client_id: input.clientId, service_id: input.serviceId, plan_step_id: input.stepId ?? null,
    scheduled_on: input.day, scheduled_at: input.time,
    ...(durationMinutes === null ? {} : { duration_minutes: durationMinutes }),
  };
  const [created] = await sql<{ id: string }[]>`insert into glow.appointments ${sql(values)} returning id`;
  return created.id;
}
