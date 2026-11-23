import { features } from "../../lib/features";
import type { TransactionSql } from "postgres";
import { cabinet } from "../../lib/practice";
import type { BookingService } from "./booking-match";

export function bookingCatalog(sql: TransactionSql, day?: string) {
  return sql<BookingService[]>`select s.id, s.name, s.minutes,
    ${features.plannedPrices.ready ? sql`glow.service_price_on(s.id,coalesce(${day ?? null}::date,glow.business_date()))` : sql`s.price_sum`} is not null as priced
    from glow.services s order by s.name`;
}

export type Passport = {
  id: string;
  name: string;
  price_sum: string | null;
  minutes: number | null;
  repeat_from_days: number | null;
  repeat_to_days: number | null;
  course_count: number | null;
  interval_days: number | null;
  buffer_minutes: number | null;
  control_days: number | null;
  before_note: string | null;
  after_note: string | null;
  course_price_sum: string | null;
  product_id: string | null;
  norm_milli: number | null;
  unit: string | null;
  product: string | null;
};
export async function readServices(sql: TransactionSql, id?: string) {
  return sql<
    Passport[]
  >`select s.id, s.name, ${features.plannedPrices.ready ? sql`glow.service_price_on(s.id,glow.business_date())` : sql`s.price_sum`}::text as price_sum, s.minutes, p.repeat_from_days, p.repeat_to_days,
    p.course_count, p.interval_days, p.buffer_minutes, p.control_days, p.before_note, p.after_note,
    p.course_price_sum::text, p.product_id, p.norm_milli, t.unit, t.name as product
    from glow.services s left join glow.service_passports p on p.service_id=s.id
    left join glow.products t on t.id=p.product_id ${id ? sql`where s.id=${id}` : sql``}
    order by s.name, s.id`;
}
export const listServices = () => cabinet((sql) => readServices(sql));
export const getServicePassport = async (id: string) => (await cabinet((sql) => readServices(sql, id)))[0] ?? null;
