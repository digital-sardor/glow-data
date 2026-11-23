import { PageHeader, Section } from "../../../components/ui";
import { ProfileButton } from "../../../components/ui/profile-menu";
import { currentTier } from "../../../features/tier/data";
import { TierSwitch } from "../../../features/tier/switch";

export default async function SettingsPage() {
  const tier = await currentTier();
  return <div className="page">
    <PageHeader title="Настройки" back="/cabinet" backLabel="На сегодня" actions={<ProfileButton place="head" />} />
    <Section id="version" title="Версия кабинета" description="Во время тестирования версию можно менять в любой момент.">
      <TierSwitch tier={tier} />
    </Section>
  </div>;
}
