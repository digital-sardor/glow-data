import type { ModuleSlots } from "../tier/slots";
import { AppointmentSchedule } from "./appointment";
import { ScheduleSettings } from "./settings";
import { CapacityCard, capacityPreview, ScheduleViews } from "./views";
import "./schedule.css";

export const slots: ModuleSlots = {
  today: [
    { feature: "schedule", Component: ScheduleViews },
    { feature: "capacity", Component: CapacityCard, preview: capacityPreview },
  ],
  appointment: [{ feature: "schedule", Component: AppointmentSchedule }],
  settingsSchedule: [{ feature: "schedule", Component: ScheduleSettings }],
};
