import type { ModuleSlots } from "../tier/slots";
import { CameraPanel, ClosedCamera } from "./camera-panel";
import { PassportLink } from "./passport-link";
import { CourseProgress } from "./progress";
import { facePreview, passportPreview, photoPreview } from "./previews";
import { FaceCard } from "./face";
import { HealthCard, HealthWarning } from "./health";

export const slots: ModuleSlots = {
  client: [
    { feature: "healthForm", load: HealthCard },
    { feature: "coursePhotos", load: CourseProgress, preview: photoPreview },
    { feature: "procedurePassport", load: PassportLink, preview: passportPreview },
  ],
  appointmentFields: [{ feature: "coursePhotos", load: CameraPanel }],
  appointment: [
    { feature: "healthForm", load: HealthWarning },
    { feature: "faceMap", load: FaceCard, preview: facePreview },
    { feature: "coursePhotos", load: ClosedCamera },
  ],
};
