import { cabinet } from "../../lib/practice";
import { addDays, dateRange, minutesOf, weekday } from "../schedule/time";
import { workHours } from "../schedule/data";
import { bounds, monthProfit, serviceRates } from "./data";
import { can, features } from "../../lib/features";

export async function outlook(month: string) {
  const r = await monthProfit(month);
  return cabinet(async (sql) => {
    const start = addDays(r.asOf, -89);
    const history = await serviceRates(sql, start, r.asOf);
    const minutes = history.reduce((a, s) => a + s.minutes, 0);
    const perHour = minutes ? (history.reduce((a, s) => a + Number(s.amount), 0) * 60) / minutes : null;
    const rules = await workHours(r.first, r.last, sql);
    const dailyRules = await sql<{ start: string; stop: string | null; amount: string }[]>`
      select starts_on::text as start,stopped_on::text as stop,amount_sum::text as amount
      from glow.expense_rules where cadence='workday' and starts_on<=${r.last} and (stopped_on is null or stopped_on>${r.first})`;
    const days = dateRange(r.first, r.last).map((day) => ({
      day,
      weekday: weekday(day),
      minutes: r.calendar.find((d) => d.day === day)?.minutes || 0,
      exception: rules.exceptions.some((e) => e.start <= day && e.end >= day),
      rent: dailyRules
        .filter((rule) => day >= rule.start && (!rule.stop || day < rule.stop))
        .reduce((a, v) => a + Number(v.amount), 0),
    }));
    const rows = await sql<
      { day: string; amount: string }[]
    >`select recorded_on::text as day,sum(amount_sum)::text as amount
      from glow.charges where recorded_on between ${r.first} and ${r.asOf} group by recorded_on`;
    const weekdays = Array.from({ length: 7 }, (_, w) => {
      const earned = rows.filter((e) => weekday(e.day) === w);
      const worked = new Set([
        ...days.filter((d) => d.weekday === w && d.minutes > 0 && d.day <= r.asOf).map((d) => d.day),
        ...earned.map((d) => d.day),
      ]);
      return {
        weekday: w,
        days: worked.size,
        average: worked.size
          ? Math.round(earned.reduce((a, x) => a + Number(x.amount), 0) / worked.size)
          : null,
      };
    }).sort((a, b) => (b.average ?? -Infinity) - (a.average ?? -Infinity));
    const samples = await sql<
      { day: string; time: string; duration: number }[]
    >`select v.visited_on::text as day,to_char(a.scheduled_at,'HH24:MI') as time,
      coalesce(a.duration_minutes,s.minutes) as duration from glow.visits v join glow.appointments a on a.id=v.appointment_id
      left join glow.services s on s.id=a.service_id where v.visited_on between ${start} and ${r.asOf}
      and coalesce(a.duration_minutes,s.minutes)>0`;
    const price = features.plannedPrices.ready
      ? sql`glow.service_price_on(s.id,a.scheduled_on)`
      : sql`s.price_sum`;
    const [book] = await sql`select coalesce(sum(coalesce(step.estimate_sum,${price})),0) as amount,
      count(*) filter(where coalesce(step.estimate_sum,${price}) is null)::int as unknown from glow.appointments a
      left join glow.services s on s.id=a.service_id left join glow.plan_steps step on step.id=a.plan_step_id
      where a.status='booked' and a.scheduled_on between greatest(${r.first}::date,${r.today}::date) and ${r.last}
      and not exists(select from glow.visits v where v.appointment_id=a.id)`;
    const [returns] =
      r.last >= r.today && (await can("retention", sql))
        ? await sql`
      select sum(estimate) as amount from (select d.client_id,max(d.amount) as estimate
        from glow.retention_due(${r.today},null) d where d.kind in ('course','repeat','cancelled','long')
        and d.due<=${r.last}
        and not exists(select from glow.payment_dues pd join glow.agreements ag on ag.id=pd.agreement_id
          where d.kind='repeat' and pd.client_id=d.client_id and pd.due_on=d.due and ag.note=d.detail)
        and not exists(select from glow.appointments a where a.client_id=d.client_id
          and a.status='booked' and a.scheduled_on between ${r.today} and ${r.last}
          and not exists(select from glow.visits v where v.appointment_id=a.id))
        group by d.client_id) opportunities`
        : [];
    return {
      days,
      samples: samples.map((s) => ({
        weekday: weekday(s.day),
        start: minutesOf(s.time),
        duration: s.duration,
      })),
      perHour,
      weekdays,
      ceiling: perHour === null ? null : Math.round((days.reduce((a, d) => a + d.minutes, 0) * perHour) / 60),
      booked: Number(book.amount),
      unknown: Number(book.unknown),
      possible: returns ? Number(returns.amount || 0) : null,
      projected: r.revenue + Number(book.amount),
      today: r.today,
      month: bounds(month).first,
    };
  });
}
