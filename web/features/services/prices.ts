import type { TransactionSql } from "postgres";
import { features } from "../../lib/features";
import { InputError } from "../../lib/practice";

/** После первого изменения по дате сохраняем прежнюю базовую цену для прошлых дней. */
export async function basePriceAfterEdit(sql: TransactionSql, id: string, price: number | null) {
  if (!features.plannedPrices.ready) return price;
  const [state] = await sql`select price_sum, glow.service_price_on(s.id,glow.business_date()) as effective,
    exists(select from glow.service_prices where service_id=s.id) as history,
    (select price_sum from glow.service_prices where service_id=s.id and effective_on>glow.business_date()
      order by effective_on limit 1) as future from glow.services s where s.id=${id}`;
  if (!state || !state.history) return price;
  if (price !== null && price === Number(state.effective)) return state.price_sum;
  if (price === null) throw new InputError("У услуги есть цены по датам. Укажите текущую разовую цену.");
  if (state.future !== null && price >= Number(state.future))
    throw new InputError("Текущая цена достигла будущей. Сначала измените запланированное повышение.");
  await sql`insert into glow.service_prices(service_id,effective_on,price_sum) values(${id},glow.business_date(),${price})
    on conflict(cabinet_id,service_id,effective_on) do update set price_sum=excluded.price_sum`;
  return state.price_sum;
}
