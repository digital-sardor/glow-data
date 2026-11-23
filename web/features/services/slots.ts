import type { ModuleSlots } from "../tier/slots";
import { CatalogLink, WelcomeServices } from "./catalog";
import { PassportFields, RepeatVisit } from "./appointment";

import { Courses, Reminder, ReminderEditor } from "./client";
import { ClosedDiscount, DiscountInput, DiscountSummary, UsageReceipt } from "./visit-extras";

export const slots: ModuleSlots = {
  settingsServices: [{ feature: "services", Component: CatalogLink }],
  welcome: [{ feature: "services", Component: WelcomeServices }],
  client: [{ feature: "courses", Component: Courses }, { feature: "visitNotes", Component: ReminderEditor }],
  appointment: [{ feature: "visitNotes", Component: Reminder }, { feature: "discounts", Component: ClosedDiscount }, { feature: "servicePassport", Component: UsageReceipt }],
  finances: [{ feature: "discounts", Component: DiscountSummary }],
  appointmentFields: [{ feature: "repeatVisit", Component: RepeatVisit }, { feature: "servicePassport", Component: PassportFields },
    { feature: "discounts", Component: DiscountInput }],
};
