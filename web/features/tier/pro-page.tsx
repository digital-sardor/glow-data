import { PageHeader, Section } from "../../components/ui";
import { features, type FeatureKey } from "../../lib/features";
import { inCabinet } from "../../lib/session";
import { retentionPreview } from "../retention/data";
import { currentTier } from "./data";
import { accessFor } from "../../lib/features";
import { slots as medical } from "../medical/slots";
import { slots as services } from "../services/slots";
import { slots as stock } from "../stock2/slots";
import { slots as schedule } from "../schedule/slots";
import { slots as retention } from "../retention/slots";
import { slots as profit } from "../profit/slots";
import { slots as dayplan } from "../dayplan/slots";
import type { ModuleSlots, SlotProps } from "./slots";
import { TierSwitch } from "./switch";
import type { ProMetric } from "./gate";

const modules: ModuleSlots[] = [medical, schedule, dayplan, services, stock, retention, profit];

/* Закрытые функции разделов с числом кабинета. Слоты, которым нужна клиентка или запись, сюда не входят. */
async function lockedMetrics(requests: { name: keyof SlotProps; context: unknown }[]) {
  const tier = await currentTier();
  const seen = new Set<FeatureKey>();
  const out: { feature: FeatureKey; metric: ProMetric }[] = [];
  for (const { name, context } of requests) for (const module of modules) for (const entry of module[name] ?? []) {
    if (seen.has(entry.feature) || accessFor(entry.feature, tier) !== "locked" || !entry.preview) continue;
    seen.add(entry.feature);
    const metric = await (entry.preview as (props: unknown) => Promise<ProMetric | null>)(context).catch(() => null);
    if (metric) out.push({ feature: entry.feature, metric });
  }
  return out;
}

/* «Что даёт Pro» (K, круг 4): одна страница вместо закрытых карточек на каждом экране.
   Каждая строка — закрытая функция и настоящее число этого кабинета; внизу — переключатель версии. */
export async function ProPage() {
  const tier = await currentTier();
  const clock = await inCabinet(async sql => {
    const [row] = await sql<{ today: string; first: string }[]>`
      select glow.business_date()::text as today, date_trunc('month', glow.business_date())::date::text as first`;
    return row;
  });
  const date = clock?.today ?? "";
  const period = { date, from: clock?.first ?? date, to: date, clientId: null };
  const items = tier === "pro" ? [] : await lockedMetrics([
    { name: "today", context: { date } }, { name: "todayEnd", context: { date } }, { name: "clients", context: { date } },
    { name: "finances", context: period }, { name: "analytics", context: period }, { name: "stock", context: {} },
    { name: "settingsServices", context: {} }, { name: "settingsSchedule", context: {} },
    { name: "settingsTemplates", context: {} }, { name: "settingsExpenses", context: {} },
  ]);
  const extra: { feature: FeatureKey; metric: ProMetric }[] = [];
  if (tier !== "pro" && !items.some(item => item.feature === "retention") && features.retention.ready)
    extra.push({ feature: "retention", metric: await retentionPreview({ date }) });
  const rows = [...extra, ...items].filter(item => item.metric.value !== 0);
  return <div className="page">
    <PageHeader title="Что даёт Pro" back="/cabinet" backLabel="Сегодня"
      subtitle={tier === "pro" ? "Сейчас включена Pro: всё ниже уже открыто" : "Цифры — из вашего кабинета"} />
    {rows.length > 0 && <Section title="Что откроется сразу">
      <ul className="list pro-page-list">{rows.map(({ feature, metric }) =>
        <li key={feature} className="lrow">
          <span className="lrow-main"><span className="lrow-title">{features[feature].title}</span><span className="lrow-sub">{metric.label}</span></span>
          <span className="lrow-end num">{metric.value.toLocaleString("ru-RU")}{metric.unit ? ` ${metric.unit}` : ""}</span>
        </li>)}</ul>
    </Section>}
    <Section title="Версия кабинета" id="version" description="Переключить можно в любой момент, данные не меняются.">
      <TierSwitch tier={tier} />
    </Section>
  </div>;
}
