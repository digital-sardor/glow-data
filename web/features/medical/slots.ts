import type { ModuleSlots } from "../tier/slots";
import { CameraPanel, ClosedCamera } from "./camera-panel";
import { CourseProgress } from "./progress";
import { FaceCard } from "./face";
import { HealthCard, HealthWarning } from "./health";

export const slots: ModuleSlots = {
  client: [{feature:"healthForm",Component:HealthCard},{feature:"coursePhotos",Component:CourseProgress}],
  appointmentFields: [{feature:"coursePhotos",Component:CameraPanel}],
  appointment: [{feature:"healthForm",Component:HealthWarning},{feature:"faceMap",Component:FaceCard},{feature:"coursePhotos",Component:ClosedCamera}],
};
