import type { ReactNode } from "react";
import type { FeatureKey } from "../../lib/features";
import type { ProMetric } from "./gate";

type EmptyProps = Record<string, never>;
type DateProps = { date: string };
type AppointmentProps = DateProps & { appointmentId: string; clientId: string; visitId: string | null; status: string };
type PeriodProps = { date: string; from: string; to: string; clientId: string | null };

export type SlotProps = {
  today: DateProps & { view?: "day" | "week" | "month" };
  todayEnd: DateProps;
  appointment: AppointmentProps;
  appointmentFields: AppointmentProps;
  client: DateProps & { clientId: string };
  clients: DateProps;
  finances: PeriodProps;
  analytics: PeriodProps;
  stock: EmptyProps;
  welcome: EmptyProps;
  settingsServices: EmptyProps;
  settingsSchedule: EmptyProps;
  settingsTemplates: EmptyProps;
  settingsExpenses: EmptyProps;
};

type Entry<P> = {
  feature: FeatureKey;
  // A server loader returns content with resolved data. Interactive children remain React elements.
  load: (props: P) => ReactNode | Promise<ReactNode>;
  preview?: (props: P) => Promise<ProMetric | null>;
};

export type ModuleSlots = { [K in keyof SlotProps]?: readonly Entry<SlotProps[K]>[] };
