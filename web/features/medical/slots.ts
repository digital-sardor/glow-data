import type { ModuleSlots } from "../tier/slots";
import { CameraPanel, ClosedCamera } from "./camera-panel";
import { PassportLink } from "./passport-link";
import { CourseProgress } from "./progress";
import { facePreview, passportPreview, photoPreview } from "./previews";
import { FaceCard } from "./face";
import { HealthCard, HealthWarning } from "./health";

export const slots: ModuleSlots = {
  client: [
    { feature: "healthForm", Component: HealthCard },
    { feature: "coursePhotos", Component: CourseProgress, preview: photoPreview },
    { feature: "procedurePassport", Component: PassportLink, preview: passportPreview },
  ],
  appointmentFields: [{ feature: "coursePhotos", Component: CameraPanel }],
  appointment: [
    { feature: "healthForm", Component: HealthWarning },
    { feature: "faceMap", Component: FaceCard, preview: facePreview },
    { feature: "coursePhotos", Component: ClosedCamera },
  ],
};
