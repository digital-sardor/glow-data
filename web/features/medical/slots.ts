import type { ModuleSlots } from "../tier/slots";
import { HealthCard, HealthWarning } from "./health";

export const slots: ModuleSlots = {
  client: [{feature:"healthForm",Component:HealthCard}],
  appointment: [{feature:"healthForm",Component:HealthWarning}],
};
