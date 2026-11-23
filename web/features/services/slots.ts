import type { ModuleSlots } from "../tier/slots";
import { CatalogLink, WelcomeServices } from "./catalog";
import { PassportFields, RepeatVisit } from "./appointment";

import { Courses, coursePreview, Reminder, ReminderEditor } from "./client";
import { ClosedDiscount, DiscountInput, DiscountSummary, discountsPreview, UsageReceipt } from "./visit-extras";

import { ProtocolForm, ProtocolReceipt, TimerForm } from "./templates";

export const slots: ModuleSlots = {
  settingsServices: [{ feature: "services", Component: CatalogLink }],
  welcome: [{ feature: "services", Component: WelcomeServices }],
  client: [
    { feature: "courses", Component: Courses, preview: coursePreview },
    { feature: "visitNotes", Component: ReminderEditor },
  ],
  appointment: [
    { feature: "visitNotes", Component: Reminder },
    { feature: "discounts", Component: ClosedDiscount },
    { feature: "servicePassport", Component: UsageReceipt },
    { feature: "protocols", Component: ProtocolReceipt },
  ],
  finances: [{ feature: "discounts", Component: DiscountSummary, preview: discountsPreview }],
  appointmentFields: [
    { feature: "repeatVisit", Component: RepeatVisit },
    { feature: "servicePassport", Component: PassportFields },
    { feature: "discounts", Component: DiscountInput },
    { feature: "protocols", Component: ProtocolForm },
    { feature: "timers", Component: TimerForm },
  ],
};
