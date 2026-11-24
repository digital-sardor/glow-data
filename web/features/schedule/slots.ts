import type { ModuleSlots } from "../tier/slots";
import { CalendarSettings, calendarPreview } from "./calendar-settings";
import { AppointmentSchedule } from "./appointment";
import { AppointmentCourse } from "./appointment-course";
import { ClientWaiting, ScheduleWaitlist, waitlistPreview } from "./planning";
import { WorkplaceAppointment, WorkplaceSettings, workplacesPreview } from "./workplace-ui";
import { ScheduleSettings } from "./settings";
import { CapacityCard, capacityPreview, ScheduleViews } from "./views";
import "./schedule.css";

export const slots: ModuleSlots = {
  today: [
    { feature: "schedule", load: ScheduleViews },
    { feature: "capacity", load: CapacityCard, preview: capacityPreview },
  ],
  todayEnd: [
    // «Свободные окна» живут чипами в листе записи (gap-chips.tsx), отдельной карточки на «Сегодня» нет (K, 24.11).
    { feature: "waitlist", load: ScheduleWaitlist, preview: waitlistPreview },
    // «Подготовка к завтра» — шагом внутри «Закрыть день» (features/dayplan/close.tsx), не карточкой (K, 24.11).
  ],
  client: [
    // «Запись курса» — строкой «Записать весь курс» в плане клиентки (client-plans.tsx), не отдельной карточкой (K, 24.11).
    { feature: "waitlist", load: ClientWaiting },
    // «Надёжность клиентки» — строкой в шапке карточки («2 неявки из 12 записей»), без отдельного блока (K, 24.11).
  ],
  appointment: [
    { feature: "schedule", load: AppointmentSchedule },
    { feature: "workplaces", load: WorkplaceAppointment },
    // Закрытый приём курса: «Записать весь курс» одной строкой (K, 24.11).
    { feature: "courseBooking", load: AppointmentCourse },
  ],
  settingsSchedule: [
    { feature: "schedule", load: ScheduleSettings },
    { feature: "workplaces", load: WorkplaceSettings, preview: workplacesPreview },
    { feature: "calendar", load: CalendarSettings, preview: calendarPreview },
  ],
};
