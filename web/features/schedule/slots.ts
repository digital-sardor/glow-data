import type { ModuleSlots } from "../tier/slots";
import { CalendarSettings, calendarPreview } from "./calendar-settings";
import { AppointmentSchedule } from "./appointment";
import { ClientReliability, reliabilityPreview } from "./reliability";
import { ClientWaiting, CourseBooking, ScheduleGaps, ScheduleWaitlist, coursePreview, gapPreview, waitlistPreview } from "./planning";
import { TomorrowCard, tomorrowPreview } from "./tomorrow-ui";
import { WorkplaceAppointment, WorkplaceSettings, workplacesPreview } from "./workplace-ui";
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
    { feature: "tomorrow", Component: TomorrowCard, preview: tomorrowPreview },
  ],
  client: [
    { feature: "courseBooking", Component: CourseBooking, preview: coursePreview },
    { feature: "waitlist", Component: ClientWaiting },
    { feature: "clientReliability", Component: ClientReliability, preview: reliabilityPreview },
  ],
  appointment: [
    { feature: "schedule", Component: AppointmentSchedule },
    { feature: "workplaces", Component: WorkplaceAppointment },
  ],
  settingsSchedule: [
    { feature: "schedule", Component: ScheduleSettings },
    { feature: "workplaces", Component: WorkplaceSettings, preview: workplacesPreview },
    { feature: "calendar", Component: CalendarSettings, preview: calendarPreview },
  ],
};
