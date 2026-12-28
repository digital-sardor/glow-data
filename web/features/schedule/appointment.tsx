import { MutationForm } from "../../components/ui/mutation-form";
import { cabinet } from "../../lib/practice";
import type { SlotProps } from "../tier/slots";
import { setConfirmed } from "./settings-actions";

export async function AppointmentSchedule({ appointmentId, visitId, status }: SlotProps["appointment"]) {
  if (visitId || status !== "booked") return null;
  const {confirmed, revision} = await cabinet(async sql => {
    const [item] = await sql<{ confirmed: boolean; revision: number }[]>`
      select confirmed_at is not null as confirmed, schedule_revision as revision from glow.appointments where id = ${appointmentId}`;
    return item ?? {confirmed:false,revision:-1};
  });
  return <div className="schedule-confirmation" role="group" aria-label="Подтверждение записи"><MutationForm save={setConfirmed.bind(null, appointmentId, !confirmed, revision)}
      variant="secondary" submit={confirmed ? "Снять отметку" : "Подтвердить"}><></></MutationForm></div>;
}
