import type { ModuleSlots } from "../tier/slots";
import { CatalogLink, WelcomeServices } from "./catalog";
import { CycleWindow, RepeatVisit } from "./appointment";

export const slots: ModuleSlots = {
  settingsServices: [{ feature: "services", Component: CatalogLink }],
  welcome: [{ feature: "services", Component: WelcomeServices }],
  appointmentFields: [{ feature: "repeatVisit", Component: RepeatVisit }, { feature: "servicePassport", Component: CycleWindow }],
};
