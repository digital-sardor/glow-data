import { slots as medical } from "../medical/slots";
import { slots as services } from "../services/slots";
import { slots as stock } from "../stock2/slots";
import { slots as schedule } from "../schedule/slots";
import { slots as retention } from "../retention/slots";
import { slots as profit } from "../profit/slots";
import { slots as dayplan } from "../dayplan/slots";
import { accessFor, type FeatureKey } from "../../lib/features";
import type { Tier } from "./data";
import { FeatureGate } from "./gate";
import type { ModuleSlots, SlotProps } from "./slots";

const modules: ModuleSlots[] = [medical, schedule, dayplan, services, stock, retention, profit];

export function hasVisibleSlot(name: keyof SlotProps, tier: Tier, where?: (feature: FeatureKey) => boolean) {
  return modules.some(module => module[name]?.some(entry => {
    if (where && !where(entry.feature)) return false;
    const access = accessFor(entry.feature, tier);
    return access === "open" || (access === "locked" && entry.preview !== undefined);
  }));
}

export function FeatureSlot<K extends keyof SlotProps>({ name, context, where }: {
  name: K; context: SlotProps[K]; where?: (feature: FeatureKey) => boolean;
}) {
  return modules.flatMap((module, index) => (module[name] ?? [])
    .filter(entry => !where || where(entry.feature))
    .map(({ feature, Component, preview }) =>
    <FeatureGate key={`${index}-${feature}`} feature={feature} hideZero={!name.startsWith("settings")} preview={preview && (() => preview(context))}>
      <Component {...context} />
    </FeatureGate>));
}
