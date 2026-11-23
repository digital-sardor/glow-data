import type { ModuleSlots } from "../tier/slots";
import { DayClose } from "./close";
import { bookingPreview } from "./index";
import { TodayPlan } from "./plan";

export const slots: ModuleSlots = {
  today:[{feature:"dayplan",Component:TodayPlan,preview:bookingPreview}],
  todayEnd:[{feature:"closeDay",Component:DayClose}],
};
