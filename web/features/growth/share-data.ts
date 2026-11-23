import type { TransactionSql } from "postgres";
import { windowText, dateText } from "../../lib/dates";
import { businessClock, money } from "../../lib/practice";
import { schedulePeriod } from "../schedule/data";
import { addDays, freeIntervals, minutesOf, timeOf, weekday, weekdays } from "../schedule/time";
import { readServices } from "../services";

export type Poster = {
  kind: "windows" | "price";
  title: string;
  subtitle?: string;
  rows: { label: string; detail: string }[];
  empty: string;
};

export async function windowsPoster(sql: TransactionSql): Promise<Poster> {
  const { day: from } = await businessClock(sql);
  const to = addDays(from, 6);
  const { days, clock } = await schedulePeriod(sql, from, to);
  const rows = days.flatMap(day => {
    if (!day.hours) return [];
    const earliest = day.date === clock.day ? Math.ceil((minutesOf(clock.time) + 1) / 15) * 15 : 0;
    const times = freeIntervals(day.hours, day.busy, earliest)
      .filter(gap => gap.end - gap.start >= 30)
      .map(gap => `${timeOf(gap.start)}–${timeOf(gap.end)}`);
    const groups = [];
    for (let index = 0; index < times.length; index += 3) {
      groups.push({
        label: `${weekdays[weekday(day.date)]}, ${dateText(day.date)}`,
        detail: times.slice(index, index + 3).join("  ·  "),
      });
    }
    return groups;
  });
  return {
    kind: "windows", title: "Свободные окна\nна неделю", subtitle: windowText(from, to),
    rows, empty: days.some(day => day.hours) ? "На этой неделе свободных окон от 30 минут нет." : "Сначала задайте рабочие часы в настройках графика.",
  };
}

export async function pricePoster(sql: TransactionSql): Promise<Poster> {
  const services = await readServices(sql);
  return {
    kind: "price", title: "Прайс на услуги",
    rows: services.flatMap(service => service.price_sum === null ? [] :
      [{ label: service.name, detail: money(service.price_sum) }]),
    empty: "Укажите цену хотя бы для одной услуги.",
  };
}
