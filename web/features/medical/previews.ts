import { cabinet } from "../../lib/practice";

export function photoPreview({ clientId }: { clientId: string }) {
  return cabinet(async (sql) => {
    const [row] =
      await sql`select count(*)::int as value from glow.photos where client_id=${clientId} and uploaded_at is not null`;
    return { value: Number(row.value), label: "Снимков в истории клиентки" };
  });
}

export function passportPreview({ clientId }: { clientId: string }) {
  return cabinet(async (sql) => {
    const [row] = await sql`select count(*)::int as value from glow.visits where client_id=${clientId}`;
    return { value: Number(row.value), label: "Завершённых приёмов в паспорте" };
  });
}

export function facePreview({ appointmentId }: { appointmentId: string }) {
  return cabinet(async (sql) => {
    const [row] = await sql`select count(distinct zone)::int as value from glow.medical_face_maps m
      cross join lateral unnest(m.amounts) with ordinality as n(amount,zone)
      where m.appointment_id=${appointmentId} and n.amount>0`;
    return { value: Number(row.value), label: "Отмеченных зон на приёме" };
  });
}
