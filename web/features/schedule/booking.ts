import type { TransactionSql } from "postgres";
import { can } from "../../lib/features";
import { whole } from "../../lib/practice";
import { defaultDuration } from "./time";

type Booking = { day: string; time: string; serviceId: string | null };

export async function readBookingDetails(sql: TransactionSql, data: FormData, { serviceId }: Booking) {
  if (!await can("schedule", sql)) return { durationMinutes: null };
  const duration = whole(data, "durationMinutes", { min: 1, max: 1440, optional: true, label: "Длительность" });
  const [service] = !duration && serviceId
    ? await sql<{ minutes: number | null }[]>`select minutes from glow.services where id = ${serviceId}`
    : [];
  return { durationMinutes: duration || Math.min(service?.minutes ?? defaultDuration, 1440) };
}
