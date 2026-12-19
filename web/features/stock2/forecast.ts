import type { TransactionSql } from "postgres";

export type StockNeed = { productId: string; name: string; unit: string; availableMilli: number; needMilli: number; covered: number; planned: number; minMilli: number; buyMilli: number };

/** На даты записей расходуем виртуальные остатки в порядке срока. К воскресенью
 * должен остаться установленный минимум. Открытые флаконы — отдельные порции. */
export async function shoppingList(sql: TransactionSql, day: string) {
  // End of the business week, calculated on a date without a local time offset.
  const sunday = new Date(day + "T00:00:00Z");
  sunday.setUTCDate(sunday.getUTCDate() + (7 - sunday.getUTCDay()) % 7);
  const period = { until: sunday.toISOString().slice(0,10) };
  const [products, portions, appointments] = await Promise.all([
    sql<{id:string; name:string; unit:string; minimum:string}[]>`select p.id,p.name,p.unit,coalesce(m.min_milli,0)::text as minimum
      from glow.products p left join glow.stock2_minimums m on m.product_id=p.id order by p.name,p.id`,
    sql<{product_id:string; expiry:string; milli:string}[]>`select product_id,expiry::text,milli::text from glow.stock2_portions
      where milli>0 and expiry>=${day}::date and (opened_on is null or opened_on<=${day}::date) order by expiry,batch_id`,
    sql<{product_id:string|null; day:string; milli:number|null}[]>`select sp.product_id,a.scheduled_on::text as day,sp.norm_milli as milli
      from glow.appointments a left join glow.plan_steps ps on ps.id=a.plan_step_id
      left join glow.service_passports sp on sp.service_id=coalesce(a.service_id,ps.service_id)
      where a.status='booked' and a.scheduled_on between ${day}::date and ${period.until}::date
      and not exists(select from glow.visits v where v.appointment_id=a.id) order by a.scheduled_on,a.scheduled_at,a.id`,
  ]);
  const perProduct = Map.groupBy(portions, row => row.product_id);
  const plannedUses = Map.groupBy(appointments, row => row.product_id);
  const items: StockNeed[] = products.map(p => {
    const stock = (perProduct.get(p.id) ?? []).map(row => ({ day: row.expiry, left:Number(row.milli) }));
    const availableMilli = stock.reduce((sum,row) => sum + row.left,0);
    let needMilli = 0, buyMilli = 0, covered=0, planned=0;
    for (const booking of plannedUses.get(p.id) ?? []) {
      if(!booking.milli)continue;
      planned++;
      let missing = Number(booking.milli);
      needMilli += missing;
      for (const portion of stock) {
        if (portion.day < booking.day) continue;
        const used = Math.min(missing,portion.left);
        portion.left -= used;
        missing -= used;
        if (!missing) break;
      }
      if(!missing)covered++;
      buyMilli += missing;
    }
    const endStock = stock.reduce((sum,row) => sum + (row.day >= period.until ? row.left : 0),0);
    const minMilli = Number(p.minimum);
    buyMilli += Math.max(0,minMilli-endStock);
    return {productId:p.id,name:p.name,unit:p.unit,availableMilli,needMilli,minMilli,buyMilli,covered,planned};
  });
  return { until:period.until, unknown:appointments.filter(row => !row.product_id).length, items };
}
