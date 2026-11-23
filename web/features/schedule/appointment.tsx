import { Section } from "../../components/ui";
import { MutationForm } from "../../components/ui/mutation-form";
import { cabinet } from "../../lib/practice";
import type { SlotProps } from "../tier/slots";
import { setConfirmed } from "./settings-actions";

export async function AppointmentSchedule({ appointmentId, visitId, status }: SlotProps["appointment"]) {
  if (visitId || status !== "booked") return null;
  const confirmed = await cabinet(async sql => {
    const [item] = await sql<{ confirmed: boolean }[]>`
      select confirmed_at is not null as confirmed from glow.appointments where id = ${appointmentId}`;
    return item?.confirmed ?? false;
  });
  return <Section title="Подтверждение записи" className="schedule-confirmation">
    <MutationForm save={setConfirmed.bind(null, appointmentId, !confirmed)}
      submit={confirmed ? "Снять подтверждение" : "Отметить «Подтвердила»"}><></></MutationForm>
  </Section>;
}
