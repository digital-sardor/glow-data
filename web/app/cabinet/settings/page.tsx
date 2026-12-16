import { InstallHelp } from "./install";
import { loadCabinetPage } from "../../../lib/session";
import styles from "./settings.module.css";
import { accessFor } from "../../../lib/features";
import { loadSlot, hasVisibleSlot } from "../../../features/tier/outlet";
import { Tabs } from "../../../components/ui/tabs";
import { ActionLink, PageHeader, Section } from "../../../components/ui";
import { ProfileButton } from "../../../components/ui/profile-menu";
import { currentCabinetPolicy } from "../../../lib/admin-cabinet";
import { TierSwitch } from "../../../features/tier/switch";
import { SettingsGroups, type SettingsGroup } from "./settings-groups";

/* «Настройки» (перестройка 23.11, поток E): главная — список групп, группа открывается своей подстраницей
   на том же адресе по якорю (#settings-schedule, #schedule-work, #expenses…); «Версия кабинета» — на главной под списком. Раньше шаблоны, цепочка,
   график и расходы шли одной лентой (~3 400 px на телефоне). */
const GROUPS = [
  { slot: "settingsServices", id: "settings-services", label: "Услуги", icon: "tag", hint: "Цены, длительность и уход после процедуры" },
  { slot: "settingsSchedule", id: "settings-schedule", label: "График", icon: "clock", hint: "Рабочие дни, часы и исключения" },
  { slot: "settingsTemplates", id: "settings-templates", label: "Сообщения", icon: "send", hint: "Шаблоны и цепочка заботы" },
  { slot: "settingsExpenses", id: "settings-expenses", label: "Расходы", icon: "finance", hint: "Аренда, материалы и другие расходы" },
] as const;

async function SettingsPage() {
  const policy = await currentCabinetPolicy();
  const { tier, flags, self_tier: editable } = policy;
  const share = accessFor("growthShare", tier, flags) === "open";
  const groups: SettingsGroup[] = await Promise.all(GROUPS
    .filter(group => group.slot !== "settingsExpenses" || accessFor("expenses", tier, flags) === "open")
    .filter(group => hasVisibleSlot(group.slot, policy) || (group.slot === "settingsServices" && share))
    .map(async group => ({ id: group.id, label: group.label, hint: group.hint, icon: group.icon, content: <>
      {group.slot === "settingsTemplates" && accessFor("templates", tier, flags) === "open" && accessFor("followup", tier, flags) === "open" ?
        <Tabs label="Настройки сообщений" tabs={[
          { id: "message-templates", label: "Шаблоны", anchors: ["templates"] },
          { id: "message-care", label: "Цепочка заботы", anchors: ["care-settings"] },
        ]}>
          <div>{await loadSlot({ name: group.slot, where: key => key === "templates", context: {} })}</div>
          <div>{await loadSlot({ name: group.slot, where: key => key !== "templates", context: {} })}</div>
        </Tabs> : await loadSlot({ name: group.slot, context: {} })}
      {group.slot === "settingsServices" && share &&
        <ActionLink href="/cabinet/growth/price" variant="quiet" size="sm">Скачать прайс</ActionLink>}
    </> })));
  return <div className={`page ${styles.settings}`}>
    <PageHeader title="Настройки" back="/cabinet" backLabel="На сегодня" actions={<ProfileButton place="head" />} />
    <SettingsGroups groups={groups} footer={<>
      <InstallHelp />
      <Section id="version" title="Версия кабинета" description={editable ? "Во время тестирования версию можно менять в любой момент." : "Версию меняет владелец Glow Data."}>
        <TierSwitch tier={tier} editable={editable} />
        <ActionLink href="/cabinet/pro" variant="ghost">Подписка и тарифы</ActionLink>
      </Section></>} />
  </div>;
}

export default loadCabinetPage(SettingsPage);
