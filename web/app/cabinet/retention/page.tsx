import { notFound } from "next/navigation";
import { RetentionPage, retentionPreview } from "../../../features/retention/screen";
import { FeatureGate } from "../../../features/tier/gate";
import { features } from "../../../lib/features";

export default function RetentionRoute() {
  if (!features.retention.ready) notFound();
  return <FeatureGate feature="retention" preview={retentionPreview}
    page={{ title: "Вернуть", about: "Список клиенток, которым пора на повтор, у кого день рождения или остался долг, и готовые сообщения для WhatsApp и Telegram." }}><RetentionPage /></FeatureGate>;
}
