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
    { feature: "notifications", load: CabinetNotifications },
    { feature: "dayplan", load: TodayPlan, preview: bookingPreview },
  ],
  analytics: [
    { feature: "pulse", load: Pulse, preview: visitPreview },
    { feature: "advisor", load: Advisor, preview: visitPreview },
  ],
  todayEnd: [
    { feature: "closeDay", load: DayClose },
    { feature: "weekSummary", load: WeekSummary, preview: visitPreview },
  ],
};
