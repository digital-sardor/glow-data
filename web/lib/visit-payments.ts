import type { TransactionSql } from "postgres";
import type { paymentMethods } from "./practice";

type Entry = {
  visit: string | null; day: string; entered: string | null;
  charge: string; received: string; method: keyof typeof paymentMethods | null;
};
const zero = BigInt(0);
const min = (a: bigint, b: bigint) => a < b ? a : b;
const positive = (v: bigint) => v > zero ? v : zero;

export async function visitPayments(sql: TransactionSql, clientId: string, visitId: string) {
  // Платёж в чеке связан с визитом. Поступления из «Расчётов» относятся ко всему клиенту.
  // Обратные записи и их оригиналы взаимно погашаются.
  const rows = await sql<Entry[]>`
    with movements as (
      select c.visit_id, coalesce(c.visit_id,c.id) as event, c.recorded_on, c.entered_at,
        c.amount_sum as charge, 0::bigint as received, null::text as method
      from glow.charges c where c.client_id=${clientId} and c.recorded_on<=glow.business_date()
        and c.reversal_of is null and not exists(select from glow.charges r where r.reversal_of=c.id)
      union all
      select p.visit_id, coalesce(p.visit_id,p.id), p.recorded_on, p.entered_at, 0,
        case when p.kind='receipt' then p.amount_sum else -p.amount_sum end, p.method
      from glow.payments p where p.client_id=${clientId} and p.recorded_on<=glow.business_date()
        and p.reversal_of is null and not exists(select from glow.payments r where r.reversal_of=p.id)
    )
    select visit_id as visit, min(recorded_on)::text as day, min(entered_at)::text as entered,
      sum(charge)::text as charge, sum(received)::text as received, min(method) as method
    from movements group by visit_id,event
    order by min(entered_at) nulls first, min(recorded_on), event`;
  const current = rows.find(row => row.visit === visitId);
  const paid = BigInt(current?.received ?? 0);
  const atVisit = { paid, method: current?.method ?? null };
  if (!current) return { ...atVisit, advance: zero, later: zero, shared: zero, uncertain: false };
  if (!current.entered && rows.some(row => row !== current && !row.entered && row.day === current.day)) {
    // Для старых движений одного дня порядок неизвестен. Сумму без ссылки на визит показываем отдельно.
    const shared = rows.filter(row => !row.visit && !row.entered && row.day === current.day)
      .reduce((sum, row) => sum + positive(BigInt(row.received)), zero);
    return { ...atVisit, advance: zero, later: zero, shared, uncertain: true };
  }

  let balance = zero, advance = zero, unpaid = zero, low = zero, high = zero, repaid = zero;
  let seen = false, adjusted = false;
  for (const row of rows) {
    const net = BigInt(row.received) - BigInt(row.charge);
    if (row === current) {
      advance = min(positive(balance), positive(-net));
      unpaid = positive(-net) - advance;
      low = high = unpaid;
      seen = true;
    } else if (seen && net > zero && high > zero) {
      // Без привязки нельзя произвольно разнести платёж по нескольким долгам.
      // Сохраняем границы остатка именно этого визита при любом распределении платежа.
      const debt = positive(-balance);
      const covered = min(net, debt);
      low = positive(low - covered);
      high = min(high, debt - covered);
      const cash = min(covered, positive(BigInt(row.received)));
      repaid += cash;
      if (cash !== covered) adjusted = true;
    }
    balance += net;
  }
  const exact = low === high && !adjusted;
  return { ...atVisit, advance, later: exact ? unpaid - low : zero, shared: exact ? zero : repaid, uncertain: false };
}
