import type { ReactNode } from "react";
import { ProLock } from "../../components/ui/cards";
import { ActionLink } from "../../components/ui";
import { accessFor, features, type FeatureKey } from "../../lib/features";
import { currentTier } from "./data";

// Число и подпись готовит сам модуль из данных текущего кабинета.
export type ProMetric = { label: string; value: number; unit?: string };

export async function FeatureGate({ feature, children, preview, hideZero = false }: {
  feature: FeatureKey;
  hideZero?: boolean;
  children: ReactNode;
  preview?: () => Promise<ProMetric | null>;
}) {
  if (!features[feature].ready) return null;
  const access = accessFor(feature, await currentTier());
  if (access === "open") return <>{children}</>;
  const metric = await preview?.();
  if (!metric || (hideZero && metric.value === 0)) return null;
  return <ProLock title={features[feature].title} figure={metric.value.toLocaleString("ru-RU")}
    unit={metric.unit} text={metric.label}
    action={<ActionLink href="/cabinet/settings#version" variant="primary" size="sm" icon="sparkle">Открыть в Pro</ActionLink>}
    hint="Переключить можно в любой момент" />;
}
