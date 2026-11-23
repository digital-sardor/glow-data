import styles from "./settings.module.css";
import { SectionLinks } from "./section-links";
import { accessFor } from "../../../lib/features";
import { FeatureSlot, hasVisibleSlot } from "../../../features/tier/outlet";
import { ActionLink, PageHeader, Section } from "../../../components/ui";
import { ProfileButton } from "../../../components/ui/profile-menu";
import { currentTier } from "../../../features/tier/data";
import { TierSwitch } from "../../../features/tier/switch";

export default async function SettingsPage() {
  const tier = await currentTier();
  const groups = [
    { slot: "settingsServices", id: "settings-services", label: "Услуги" },
    { slot: "settingsSchedule", id: "settings-schedule", label: "График" },
    { slot: "settingsTemplates", id: "settings-templates", label: "Сообщения" },
    { slot: "settingsExpenses", id: "settings-expenses", label: "Расходы" },
  ] as const;
  const share = accessFor("growthShare", tier) === "open";
  const visible = groups.filter(group => hasVisibleSlot(group.slot, tier) || (group.slot === "settingsServices" && share));
  return <div className={`page ${styles.settings}`}>
    <PageHeader title="Настройки" back="/cabinet" backLabel="На сегодня" actions={<ProfileButton place="head" />} />
    {visible.length > 0 && <SectionLinks items={[...visible.map(({ id, label }) => ({ id, label })), { id: "version", label: "Версия" }]} />}
    {visible.map(group => <section className={styles.group} key={group.id} id={group.id} aria-label={group.label}>
      {group.slot !== "settingsServices" && <h2>{group.label}</h2>}
      <FeatureSlot name={group.slot} context={{}} />
      {group.slot === "settingsServices" && share &&
        <ActionLink href="/cabinet/growth/price" variant="quiet" size="sm">Скачать прайс</ActionLink>}
    </section>)}
    <Section id="version" title="Версия кабинета" description="Во время тестирования версию можно менять в любой момент.">
      <TierSwitch tier={tier} />
    </Section>
  </div>;
}
