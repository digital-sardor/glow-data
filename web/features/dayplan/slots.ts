import type { ModuleSlots } from "../tier/slots";
import { CabinetNotifications } from "./notifications";
import { WeekSummary } from "./week";
import { Pulse, Advisor } from "./insights-ui";
import { visitPreview } from "./insights";
import { DayClose } from "./close";
import { bookingPreview } from "./index";
import { TodayPlan } from "./plan";

export const slots: ModuleSlots = {
  today: [
    { feature: "notifications", Component: CabinetNotifications },
    { feature: "dayplan", Component: TodayPlan, preview: bookingPreview },
  ],
  analytics: [
    { feature: "pulse", Component: Pulse, preview: visitPreview },
    { feature: "advisor", Component: Advisor, preview: visitPreview },
  ],
  todayEnd: [
    { feature: "closeDay", Component: DayClose },
    { feature: "weekSummary", Component: WeekSummary, preview: visitPreview },
  ],
};
