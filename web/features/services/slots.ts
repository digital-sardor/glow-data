import type { ModuleSlots } from "../tier/slots";
import { CatalogLink, WelcomeServices } from "./catalog";
import { PassportFields, RepeatVisit } from "./appointment";

import { Courses, coursePreview, Reminder, ReminderEditor } from "./client";
import { ClosedDiscount, DiscountInput, DiscountSummary, discountsPreview, UsageReceipt } from "./visit-extras";

import { ProtocolForm, ProtocolReceipt, TimerForm } from "./templates";

export const slots: ModuleSlots = {
  settingsServices: [{ feature: "services", load: CatalogLink }],
  welcome: [{ feature: "services", load: WelcomeServices }],
  client: [
    { feature: "courses", load: Courses, preview: coursePreview },
    { feature: "visitNotes", load: ReminderEditor },
  ],
  appointment: [
    { feature: "visitNotes", load: Reminder },
    { feature: "discounts", load: ClosedDiscount },
    { feature: "servicePassport", load: UsageReceipt },
    { feature: "protocols", load: ProtocolReceipt },
  ],
  finances: [{ feature: "discounts", load: DiscountSummary, preview: discountsPreview }],
  appointmentFields: [
    { feature: "repeatVisit", load: RepeatVisit },
    { feature: "servicePassport", load: PassportFields },
    { feature: "discounts", load: DiscountInput },
    { feature: "protocols", load: ProtocolForm },
    { feature: "timers", load: TimerForm },
  ],
};
