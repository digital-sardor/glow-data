import type { ModuleSlots } from "../tier/slots";
import { RetentionClient, RetentionTemplates, RetentionToday, retentionPreview } from "./screen";

import { BookingLinkTools, ReviewLinkTools } from "./public-tools";
import { CareSettings, CareToday, ReferralClient, RetentionResults } from "./growth";

export const slots: ModuleSlots = {
  todayEnd: [{ feature: "retention", Component: RetentionToday, preview: retentionPreview }, { feature: "followup", Component: CareToday }],
  client: [{ feature: "retention", Component: RetentionClient }, { feature: "referrals", Component: ReferralClient }],
  settingsTemplates: [{ feature: "templates", Component: RetentionTemplates }, { feature: "followup", Component: CareSettings }],
  appointment: [{ feature: "publicBooking", Component: BookingLinkTools }, { feature: "publicReview", Component: ReviewLinkTools }],
  analytics: [{ feature: "followup", Component: RetentionResults }],
};
