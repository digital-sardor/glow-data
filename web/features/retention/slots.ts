import type { ModuleSlots } from "../tier/slots";
import { RetentionClient, RetentionTemplates, RetentionToday, retentionPreview } from "./screen";

export const slots: ModuleSlots = {
  todayEnd: [{ feature: "retention", Component: RetentionToday, preview: retentionPreview }],
  client: [{ feature: "retention", Component: RetentionClient }],
  settingsTemplates: [{ feature: "templates", Component: RetentionTemplates }],
};
