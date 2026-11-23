import { cache } from "react";
import type { TransactionSql } from "postgres";
import { can } from "../../lib/features";
import { cabinet } from "../../lib/practice";
import { totalsFor } from "../../lib/balances";
import { schedulePeriod } from "../schedule/data";
import { addDays } from "../schedule/time";

type Counts = {
  visits: number;
  clients: number;
  returners: number;
  prepaid: number;
  priced: number;
  average_check: string | null;
};
export const share = (part: number, total: number) => (total > 0 ? Math.round((100 * part) / total) : null);

async function periodStats(sql: TransactionSql, from: string, to: string, schedule: boolean) {
  const [[stats], money, calendar] = await Promise.all([
    sql<Counts[]>`select * from glow.dayplan_visit_stats(${from}, ${to})`,
    totalsFor(sql, null, from, to),
    schedule ? schedulePeriod(sql, from, to) : null,
  ]);
  const hours = calendar?.days.reduce(
    (a, d) => ({ booked: a.booked + d.bookedMinutes, total: a.total + d.totalMinutes }),
    { booked: 0, total: 0 },
  );
  return {
    visits: stats.visits,
    clients: stats.clients,
    returning: share(stats.returners, stats.clients),
    prepaid: share(stats.prepaid, stats.priced),
    average: stats.average_check === null ? null : Number(stats.average_check),
    load: hours ? share(hours.booked, hours.total) : null,
    debt: Number(money.debt),
  };
}

// Одинаковые четыре недели: у обоих отрезков тот же состав дней недели.
export const cabinetPulse = cache((end: string) =>
  cabinet(async (sql) => {
    const schedule = await can("schedule", sql);
    const from = addDays(end, -27),
      previousEnd = addDays(from, -1),
      previousFrom = addDays(from, -28);
    const [now, before] = await Promise.all([
      periodStats(sql, from, end, schedule),
      periodStats(sql, previousFrom, previousEnd, schedule),
    ]);
    return { now, before, from, end, previousFrom, previousEnd };
  }),
);

export function visitPreview({ date }: { date: string }) {
  return cabinet(async (sql) => {
    const [r] = await sql<
      { n: number }[]
    >`select count(*)::int as n from glow.visits where visited_on between ${addDays(date, -27)} and ${date}`;
    return { value: r.n, label: "Приёмов за последние четыре недели" };
  });
}
