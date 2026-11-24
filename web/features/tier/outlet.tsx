import { Fragment } from "react";
import { slots as medical } from "../medical/slots";
import { slots as services } from "../services/slots";
import { slots as stock } from "../stock2/slots";
import { slots as schedule } from "../schedule/slots";
import { slots as retention } from "../retention/slots";
import { slots as profit } from "../profit/slots";
import { slots as dayplan } from "../dayplan/slots";
import { accessFor, type FeatureKey } from "../../lib/features";
import { currentCabinetPolicy, type CabinetPolicy } from "../../lib/admin-cabinet";
import { ProMore } from "./pro-more";
import type { ModuleSlots, SlotProps } from "./slots";
import type { ProMetric } from "./gate";

const modules: ModuleSlots[] = [medical, schedule, dayplan, services, stock, retention, profit];

export function hasVisibleSlot(name: keyof SlotProps, { tier, flags }: CabinetPolicy, where?: (feature: FeatureKey) => boolean, includePreview = true) {
  return modules.some(module => module[name]?.some(entry => {
    if (where && !where(entry.feature)) return false;
    const access = accessFor(entry.feature, tier, flags);
    return access === "open" || (includePreview && access === "locked" && entry.preview !== undefined);
  }));
}

/* Базовая версия (перестройка 23.11, поток E): в одном месте не больше одной закрытой карточки — все закрытые
   функции слота собираются в компактную «Ещё в Pro» после открытых блоков. Нулевые числа не показываются. */
export async function loadSlot<K extends keyof SlotProps>({ name, context, where }: {
  name: K; context: SlotProps[K]; where?: (feature: FeatureKey) => boolean;
}) {
  const { tier, flags } = await currentCabinetPolicy();
  const entries = modules.flatMap((module, index) => (module[name] ?? [])
    .filter(entry => !where || where(entry.feature))
    .map(entry => ({ ...entry, key: `${index}-${entry.feature}`, access: accessFor(entry.feature, tier, flags) })));
  const open = entries.filter(entry => entry.access === "open");
  type Lockable = { feature: FeatureKey; access: string; preview?: (props: never) => Promise<ProMetric | null> };
  const pickToday = (): Lockable[] => modules.flatMap(module => (module.today ?? [])
    .filter(entry => !where || where(entry.feature))
    .map(entry => ({ feature: entry.feature, preview: entry.preview as Lockable["preview"], access: accessFor(entry.feature, tier, flags) })));
  // «Сегодня» — один экран с двумя местами (today вверху, todayEnd внизу): закрытые функции обоих мест — одной
  // строкой «Ещё в Pro» внизу, а не двумя блоками (K, круг 6). Контекст обоих мест — дата дня.
  const lockable: Lockable[] = name === "today" ? [] : name === "todayEnd" ? [...pickToday(), ...entries as Lockable[]] : entries as Lockable[];
  const [content, previews] = await Promise.all([
    Promise.all(open.map(async entry => <Fragment key={entry.key}>{await entry.load(context)}</Fragment>)),
    Promise.all(lockable.filter(entry => entry.access === "locked" && entry.preview).map(async entry => {
      const metric = await entry.preview!(context as never);
      return metric && (metric.value !== 0 || name.startsWith("settings")) ? { feature: entry.feature, metric } : null;
    })),
  ]);
  const locked = previews.filter(item => item !== null);
  return <>
    {content}
    {locked.length > 0 && <ProMore items={locked} />}
  </>;
}

