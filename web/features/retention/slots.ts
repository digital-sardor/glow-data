import type { ModuleSlots } from "../tier/slots";
import { RetentionClient, RetentionTemplates, RetentionToday, retentionPreview } from "./screen";

import { BookingLinkTools, ReviewLinkTools } from "./public-tools";
import { CareSettings, CareToday, ReferralClient, RetentionResults } from "./growth";

export const slots: ModuleSlots = {
  todayEnd: [{ feature: "retention", load: RetentionToday, preview: retentionPreview }, { feature: "followup", load: CareToday }],
  client: [{ feature: "retention", load: RetentionClient }, { feature: "referrals", load: ReferralClient }],
  settingsTemplates: [{ feature: "templates", load: RetentionTemplates }, { feature: "followup", load: CareSettings }],
  appointment: [{ feature: "publicBooking", load: BookingLinkTools }, { feature: "publicReview", load: ReviewLinkTools }],
  analytics: [{ feature: "followup", load: RetentionResults }],
};
