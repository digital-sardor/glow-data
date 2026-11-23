import type { ModuleSlots } from "../tier/slots";
import { AppointmentSchedule } from "./appointment";
import { ClientReliability, reliabilityPreview } from "./reliability";
import { ClientWaiting, CourseBooking, ScheduleGaps, ScheduleWaitlist, coursePreview, gapPreview, waitlistPreview } from "./planning";
import { ScheduleSettings } from "./settings";
import { CapacityCard, capacityPreview, ScheduleViews } from "./views";
import "./schedule.css";

export const slots: ModuleSlots = {
  today: [
    { feature: "schedule", Component: ScheduleViews },
    { feature: "capacity", Component: CapacityCard, preview: capacityPreview },
  ],
  todayEnd: [
    { feature: "scheduleGaps", Component: ScheduleGaps, preview: gapPreview },
    { feature: "waitlist", Component: ScheduleWaitlist, preview: waitlistPreview },
  ],
  client: [
    { feature: "courseBooking", Component: CourseBooking, preview: coursePreview },
    { feature: "waitlist", Component: ClientWaiting },
    { feature: "clientReliability", Component: ClientReliability, preview: reliabilityPreview },
  ],
  appointment: [{ feature: "schedule", Component: AppointmentSchedule }],
  settingsSchedule: [{ feature: "schedule", Component: ScheduleSettings }],
};
