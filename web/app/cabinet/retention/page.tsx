import { notFound } from "next/navigation";
import { RetentionPage, retentionPreview } from "../../../features/retention/screen";
import { FeatureGate } from "../../../features/tier/gate";
import { features } from "../../../lib/features";

export default function RetentionRoute() {
  if (!features.retention.ready) notFound();
  return <FeatureGate feature="retention" preview={retentionPreview}><RetentionPage /></FeatureGate>;
}
