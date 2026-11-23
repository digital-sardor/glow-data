import { slots as services } from "../services/slots";
import { slots as stock } from "../stock2/slots";
import { slots as schedule } from "../schedule/slots";
import { slots as retention } from "../retention/slots";
import { slots as profit } from "../profit/slots";
import { slots as dayplan } from "../dayplan/slots";
import { FeatureGate } from "./gate";
import type { ModuleSlots, SlotProps } from "./slots";

const modules: ModuleSlots[] = [schedule, dayplan, services, stock, retention, profit];

export function FeatureSlot<K extends keyof SlotProps>({ name, context }: { name: K; context: SlotProps[K] }) {
  return modules.flatMap((module, index) => (module[name] ?? []).map(({ feature, Component, preview }) =>
    <FeatureGate key={`${index}-${feature}`} feature={feature} preview={preview && (() => preview(context))}>
      <Component {...context} />
    </FeatureGate>));
}
