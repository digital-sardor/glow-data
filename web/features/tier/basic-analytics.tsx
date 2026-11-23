import styles from "./basic-analytics.module.css";
import { Money, Section } from "../../components/ui";
import { cabinet } from "../../lib/practice";
import { FeatureGate } from "./gate";

export async function BasicAnalytics() {
  const summary = await cabinet(async sql => {
    const [row] = await sql<{ visits: number; repeat: number; revenue: string }[]>`with bounds as (
      select glow.business_date() as last, (glow.business_date() - interval '12 months')::date + 1 as first
    ), frequency as (
      select v.client_id, count(*) as visits from glow.visits v, bounds b
      where v.visited_on between b.first and b.last group by v.client_id
    )
    select (select count(*)::int from glow.visits) as visits,
      (select count(*)::int from frequency where visits >= 2) as repeat,
      (select coalesce(sum(c.amount_sum),0)::text from glow.charges c, bounds b
        where c.recorded_on between b.first and b.last) as revenue`;
    return row;
  });
  return <div className={styles.previews}>
    <FeatureGate feature="analytics" preview={async () => ({ label: "Приёмов в кабинете", value: summary.visits })}>{null}</FeatureGate>
    <Section title="За последние 12 месяцев">
      <dl className={`kpi-row ${styles.metrics}`}>
        <div><dt>Выручка за процедуры</dt><dd><Money value={summary.revenue} /></dd></div>
        <div><dt>Клиенты с двумя и более визитами</dt><dd>{summary.repeat.toLocaleString("ru-RU")}</dd></div>
      </dl>
    </Section>
  </div>;
}
