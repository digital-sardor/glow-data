import { PageHeader, Section } from "../../components/ui";
import { features, type FeatureKey } from "../../lib/features";
import { inCabinet } from "../../lib/session";
import { retentionPreview } from "../retention/data";
import { currentCabinetPolicy, type CabinetPolicy } from "../../lib/admin-cabinet";
import { accessFor } from "../../lib/features";
import { slots as medical } from "../medical/slots";
import { slots as services } from "../services/slots";
import { slots as stock } from "../stock2/slots";
import { slots as schedule } from "../schedule/slots";
import { slots as retention } from "../retention/slots";
import { slots as profit } from "../profit/slots";
import { slots as dayplan } from "../dayplan/slots";
import type { ModuleSlots, SlotProps } from "./slots";
import { Subscription } from "./subscription";
import { TierSwitch } from "./switch";
import type { ProMetric } from "./gate";

const modules: ModuleSlots[] = [medical, schedule, dayplan, services, stock, retention, profit];

/* Закрытые функции разделов с числом кабинета. Слоты, которым нужна клиентка или запись, сюда не входят. */
async function lockedMetrics(requests: { name: keyof SlotProps; context: unknown }[], flags: CabinetPolicy["flags"]) {
  const seen = new Set<FeatureKey>();
  const reads: Promise<{ feature: FeatureKey; metric: ProMetric } | null>[] = [];
  for (const { name, context } of requests) for (const module of modules) for (const entry of module[name] ?? []) {
    // Список один для обеих версий: готовые функции, закрытые в Базовой (выключенные флажком не показываются). В Pro они отмечены «Открыто».
    if (seen.has(entry.feature) || accessFor(entry.feature, "basic", flags) !== "locked" || !entry.preview) continue;
    seen.add(entry.feature);
    const preview = entry.preview as (props: unknown) => Promise<ProMetric | null>;
    reads.push(preview(context).then(metric => metric ? {feature:entry.feature, metric} : null));
  }
  return (await Promise.all(reads)).filter(item => item !== null);
}

/* «Что даёт Pro» (K, круг 4): одна страница вместо закрытых карточек на каждом экране.
   Каждая строка — закрытая функция и настоящее число этого кабинета; внизу — переключатель версии. */
export async function ProPage() {
  const policy = await currentCabinetPolicy();
  const { tier, flags, self_tier: editable } = policy;
  const clock = await inCabinet(async sql => {
    const [row] = await sql<{ today: string; first: string }[]>`
      select glow.business_date()::text as today, date_trunc('month', glow.business_date())::date::text as first`;
    return row;
  });
  const date = clock?.today ?? "";
  const period = { date, from: clock?.first ?? date, to: date, clientId: null };
  const items = await lockedMetrics([
    { name: "today", context: { date } }, { name: "todayEnd", context: { date } }, { name: "clients", context: { date } },
    { name: "finances", context: period }, { name: "analytics", context: period }, { name: "stock", context: {} },
    { name: "settingsServices", context: {} }, { name: "settingsSchedule", context: {} },
    { name: "settingsTemplates", context: {} }, { name: "settingsExpenses", context: {} },
  ], flags);
  const extra: { feature: FeatureKey; metric: ProMetric }[] = [];
  if (!items.some(item => item.feature === "retention") && accessFor("retention", "basic", flags) === "locked")
    extra.push({ feature: "retention", metric: await retentionPreview({ date }) });
  // Одинаковое число с одинаковой подписью (три функции показывают «приёмов за четыре недели») — одной строкой
  // с названиями через запятую, а не тремя одинаковыми строками (круг 6).
  const grouped = new Map<string, { features: FeatureKey[]; metric: ProMetric }>();
  for (const item of [...extra, ...items].filter(item => item.metric.value !== 0)) {
    const key = `${item.metric.label}|${item.metric.value}|${item.metric.unit ?? ""}`;
    const row = grouped.get(key);
    if (row) row.features.push(item.feature); else grouped.set(key, { features: [item.feature], metric: item.metric });
  }
  const rows = [...grouped.values()];
  return <div className="page">
    <PageHeader title="Что даёт Pro" back="/cabinet" backLabel="Сегодня"
      subtitle={tier === "pro" ? "Сейчас доступна версия Pro" : "Сейчас доступна базовая версия"} />
    {await Subscription({policy})}
    {rows.length > 0 && <Section title={tier === "pro" ? "Что даёт Pro сейчас" : "Что откроется сразу"}>
      <ul className="list pro-page-list">{rows.map(({ features: keys, metric }) =>
        <li key={keys[0]} className="lrow">
          <span className="lrow-main"><span className="lrow-title">{keys.map(key => features[key].title).join(", ")}</span><span className="lrow-sub">{metric.label}</span></span>
          <span className="lrow-end num">{metric.value.toLocaleString("ru-RU")}{metric.unit ? ` ${metric.unit}` : ""}</span>
        </li>)}</ul>
    </Section>}
    <Section title="Версия кабинета" id="version" description={editable ? "Версию можно менять в любой момент." : "Версию меняет владелец Glow Data."}>
      <TierSwitch tier={tier} editable={editable} />
    </Section>
  </div>;
}
