import styles from "./basic-analytics.module.css";
import { Money, Section } from "../../components/ui";
import { cabinet } from "../../lib/practice";
import { ProMore } from "./pro-more";

const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];

/* «Аналитика» в базовой (перестройка 23.11, поток E): сначала настоящие цифры кабинета за 12 месяцев,
   внизу — одна компактная карточка «Ещё в Pro». Раньше экран начинался с большой закрытой карточки. */
export async function BasicAnalytics() {
  const s = await cabinet(async sql => {
    const [row] = await sql<{ visits: number; repeat: number; revenue: string; year_visits: number; clients: number; best_month: string | null; best_sum: string | null }[]>`with bounds as (
      select glow.business_date() as last, (glow.business_date() - interval '12 months')::date + 1 as first
    ), frequency as (
      select v.client_id, count(*) as visits from glow.visits v, bounds b
      where v.visited_on between b.first and b.last group by v.client_id
    ), months as (
      select date_trunc('month', c.recorded_on)::date as month, sum(c.amount_sum) as total
      from glow.charges c, bounds b where c.recorded_on between b.first and b.last group by 1
    )
    select (select count(*)::int from glow.visits) as visits,
      (select count(*)::int from frequency where visits >= 2) as repeat,
      (select coalesce(sum(c.amount_sum),0)::text from glow.charges c, bounds b
        where c.recorded_on between b.first and b.last) as revenue,
      (select coalesce(sum(visits),0)::int from frequency) as year_visits,
      (select count(*)::int from frequency) as clients,
      (select month::text from months order by total desc, month desc limit 1) as best_month,
      (select m.total::text from months m order by m.total desc, m.month desc limit 1) as best_sum`;
    return row;
  });
  const average = s.year_visits ? Math.round(Number(s.revenue) / s.year_visits) : 0;
  const best = s.best_month ? `${MONTHS[Number(s.best_month.slice(5, 7)) - 1]} ${s.best_month.slice(0, 4)}` : null;
  return <div className={styles.previews}>
    <Section title="За последние 12 месяцев" description={s.visits
      ? "Считается по приёмам и начислениям кабинета."
      : "Приёмов в кабинете пока нет. Графики по месяцам, ценам, дням и часам появятся после первых приёмов."}>
      <dl className={styles.metrics}>
        <div className={styles.lead}><dt>Выручка за процедуры</dt><dd><Money value={s.revenue} /></dd></div>
        <div><dt>Клиенты с двумя и более визитами</dt><dd>{s.repeat.toLocaleString("ru-RU")}</dd></div>
        <div><dt>Клиентов за год</dt><dd>{s.clients.toLocaleString("ru-RU")}</dd></div>
        <div><dt>Визитов за год</dt><dd>{s.year_visits.toLocaleString("ru-RU")}</dd></div>
        {s.year_visits > 0 && <div><dt>Средний чек</dt><dd><Money value={average} /></dd></div>}
        {best && <div><dt>Лучший месяц</dt><dd className={styles.text}>{best}<small><Money value={s.best_sum ?? 0} /></small></dd></div>}
      </dl>
    </Section>
    <ProMore items={[{ feature: "analytics", title: "графики по месяцам, дням и услугам" /* K, круг 9: «Ещё в Pro: Аналитика» на экране «Аналитика» читалось странно */, metric: s.visits > 0 ? {
      label: "Приёмов в кабинете хватит, чтобы Pro показал графики по месяцам, ценам, дням и часам", value: s.visits, unit: "за всё время",
    } : undefined }]} />
  </div>;
}
