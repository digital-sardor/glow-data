import type { ReactNode } from "react";
import { ProLock } from "../../components/ui/cards";
import { ProMore } from "./pro-more";
import { ActionLink, PageHeader, Section } from "../../components/ui";
import { accessFor, features, type FeatureKey } from "../../lib/features";
import { currentTier } from "./data";

// Число и подпись готовит сам модуль из данных текущего кабинета.
export type ProMetric = { label: string; value: number; unit?: string };

export async function FeatureGate({ feature, children, preview, hideZero = false, page }: {
  feature: FeatureKey;
  hideZero?: boolean;
  /** Закрыт целый раздел: страница с заголовком и пояснением, а не одинокая карточка (K, круг 4). */
  page?: { title: string; back?: string; backLabel?: string; about: string; details?: ReactNode };
  children: ReactNode;
  preview?: () => Promise<ProMetric | null>;
}) {
  if (!features[feature].ready) return null;
  const access = accessFor(feature, await currentTier());
  if (access === "open") return <>{children}</>;
  const metric = await preview?.();
  if (!metric || (hideZero && metric.value === 0)) return null;
  const lock = <ProLock title={features[feature].title} figure={metric.value.toLocaleString("ru-RU")}
    unit={metric.unit} text={metric.label}
    action={<ActionLink href="/cabinet/pro" variant="ghost" size="sm">Открыть в Pro</ActionLink>} />;
  if (!page) return lock;
  return <div className="page">
    <PageHeader title={page.title} back={page.back ?? "/cabinet"} backLabel={page.backLabel ?? "Сегодня"} />
    <Section title="Сейчас в вашем кабинете" description={page.about}>{page.details}</Section>
    {/* С подробностями число кабинета уже видно выше — внизу одна тихая строка «Ещё в Pro», без повтора числа (круг 8). */}
    {page.details ? <ProMore items={[{ feature, metric }]} /> : lock}
  </div>;
}
