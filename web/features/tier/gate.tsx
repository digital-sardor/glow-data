import type { ReactNode } from "react";
import { ActionLink, Section } from "../../components/ui";
import { accessFor, features, type FeatureKey } from "../../lib/features";
import { currentTier } from "./data";

// Число и подпись готовит сам модуль из данных текущего кабинета.
export type ProMetric = { label: string; value: number; unit?: string };

function LockedCard({ title, metric }: { title: string; metric: ProMetric }) {
  return <Section title={title} icon="lock" description="Доступно в версии Pro">
    <p>{metric.label} · <strong>{metric.value.toLocaleString("ru-RU")}{metric.unit && ` ${metric.unit}`}</strong></p>
    <ActionLink href="/cabinet/settings#version" variant="secondary">Выбрать версию</ActionLink>
  </Section>;
}

export async function FeatureGate({ feature, children, preview }: {
  feature: FeatureKey;
  children: ReactNode;
  preview?: () => Promise<ProMetric | null>;
}) {
  if (!features[feature].ready) return null;
  const access = accessFor(feature, await currentTier());
  if (access === "open") return <>{children}</>;
  const metric = await preview?.();
  return metric ? <LockedCard title={features[feature].title} metric={metric} /> : null;
}
