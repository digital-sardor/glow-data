import { loadCabinetPage } from "../../../lib/session";
import { notFound } from "next/navigation";
import { loadRetentionPage, RetentionTeaser, retentionPreview } from "../../../features/retention/screen";
import { FeatureGate } from "../../../features/tier/gate";
import { featureAccess } from "../../../lib/features";

async function RetentionRoute({ searchParams }: { searchParams: Promise<{reason?: string}> }) {
  const access = await featureAccess("retention");
  if (access === "hidden") notFound();
  if (access === "open") return loadRetentionPage((await searchParams).reason === "long" ? "long" : undefined);
  return <FeatureGate feature="retention" preview={retentionPreview}
    page={{ title: "Вернуть", details: await RetentionTeaser(),
      about: "Кому пора на повтор, у кого день рождения или остался долг — с готовым сообщением для WhatsApp и Telegram." }}>{null}</FeatureGate>;
}

export default loadCabinetPage(RetentionRoute);
