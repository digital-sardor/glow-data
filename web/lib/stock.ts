import type { TransactionSql } from "postgres";

/* «Препараты» (D-038): только чтение. Все запросы идут внутри cabinet() — общее ограничение кабинетом.
   Учёт не меняется: остатки — из glow.stock2_balances, расход — из движений с приёмом (обратные записи гасят расход сами). */

export type StockBatch = {
  id: string; productId: string; name: string; series: string; expiry: string; unit: string;
  cost: number; quantity: number; value: number; received: number; receivedOn: string | null;
  traceCount: number;
  trace: { day: string; visitId: string; clientId: string; client: string; qty: number }[];
};
export type StockProduct = {
  id: string; name: string; unit: string; quantity: number; value: number;
  used30: number; used90: number; used365: number; lastUsed: string | null;
  /** Приёмов со списанием за 90 дней и первый расход вообще — прогноз «хватит на» только при достаточной истории (T3-11). */
  uses90: number; firstUsed: string | null;
  monthly: { month: string; qty: number }[]; services: { name: string; count: number }[];
};
export type StockMove = {
  kind: "receipt" | "visit" | "count" | "loss";
  id: string; productId: string; name: string; series: string; unit: string; day: string; delta: number;
  amount: number; client: string | null; clientId: string | null; reversible: boolean; reversal: string | null;
};
export type StockOverview = {
  today: string; products: StockProduct[]; batches: StockBatch[]; moves: StockMove[] | null;
  spent30: number; spentBefore30: number; productNames: { name: string; unit: string }[];
};

// Larger batches use the existing authenticated trace endpoint on demand.
const inlineTraceLimit = 12;
const n = (value: string | number | null) => Number(value ?? 0);

export async function stockOverview(sql: TransactionSql, today: string, includeMoves = true): Promise<StockOverview> {
  const [batches, received, trace, monthly, services, spend, moves] = await Promise.all([
    sql<{ id: string; product_id: string; name: string; series: string; expiry: string; unit: string; cost: string; quantity: string; value: string }[]>`
      select id, product_id, name, series, expires_on::text as expiry, unit, unit_cost_sum::text as cost, quantity::text, value_sum::text as value
      from glow.stock2_balances order by name, expires_on, series`,
    // Приход партии: положительные движения без приёма, за вычетом отменённых приходов.
    sql<{ batch_id: string; qty: string; first: string | null }[]>`
      select batch_id, sum(quantity_delta)::text as qty, min(recorded_on) filter (where reversal_of is null)::text as first
      from glow.stock2_movements where kind = 'receipt' group by batch_id`,
    // Прослеживаемость серии: кому и когда введено (обратные записи по приёму уже вычтены).
    stockTrace(sql, true),
    sql<{ product_id: string; month: string; qty: string }[]>`
      select b.product_id, to_char(date_trunc('month', m.recorded_on), 'YYYY-MM') as month, (-sum(m.quantity_delta))::text as qty
      from glow.stock2_movements m join glow.batches b on b.id = m.batch_id
      where m.visit_id is not null and m.recorded_on > (${today}::date - interval '12 months')
      group by 1, 2`,
    // В каких услугах расходуется: услуга записи или начисления этого приёма.
    sql<{ product_id: string; name: string; count: string }[]>`
      with used as (
        select b.product_id, m.visit_id from glow.stock2_movements m join glow.batches b on b.id = m.batch_id
        where m.visit_id is not null group by 1, 2 having sum(m.quantity_delta) < 0
      )
      select u.product_id, coalesce(sa.name, sc.name, 'Без услуги') as name, count(*)::text as count
      from used u join glow.visits v on v.id = u.visit_id
      left join glow.appointments a on a.id = v.appointment_id left join glow.services sa on sa.id = a.service_id
      left join lateral (select s.name from glow.charges ch join glow.services s on s.id = ch.service_id
        where sa.id is null and ch.visit_id = v.id and ch.reversal_of is null limit 1) sc on true
      group by 1, 2 order by count(*) desc, 2`,
    sql<{ product_id: string; d30: string; d90: string; d365: string; c30: string; cb30: string; last: string | null; uses90: number; first: string | null }[]>`
      select b.product_id,
        (-coalesce(sum(m.quantity_delta) filter (where m.recorded_on > ${today}::date - 30), 0))::text as d30,
        (-coalesce(sum(m.quantity_delta) filter (where m.recorded_on > ${today}::date - 90), 0))::text as d90,
        (-coalesce(sum(m.quantity_delta) filter (where m.recorded_on > ${today}::date - 365), 0))::text as d365,
        (-coalesce(sum(m.amount_delta_sum) filter (where m.recorded_on > ${today}::date - 30), 0))::text as c30,
        (-coalesce(sum(m.amount_delta_sum) filter (where m.recorded_on > ${today}::date - 60 and m.recorded_on <= ${today}::date - 30), 0))::text as cb30,
        max(m.recorded_on) filter (where m.reversal_of is null and m.quantity_delta < 0)::text as last,
        (count(distinct m.visit_id) filter (where m.reversal_of is null and m.quantity_delta < 0 and m.recorded_on > ${today}::date - 90))::int as uses90,
        min(m.recorded_on) filter (where m.reversal_of is null and m.quantity_delta < 0)::text as first
      from glow.stock2_movements m join glow.batches b on b.id = m.batch_id
      where m.visit_id is not null group by 1`,
    includeMoves ? stockMovements(sql) : null,
  ]);
  const productNames = await sql<{ name: string; unit: string }[]>`select name, unit from glow.products order by name`;

  const receivedBy = new Map(received.map(row => [row.batch_id, row]));
  const traceBy = new Map<string, StockBatch["trace"]>();
  const traceCounts = new Map<string, number>();
  for (const row of trace) {
    traceCounts.set(row.batchId, row.total);
    if (row.total > inlineTraceLimit) continue;
    const group = traceBy.get(row.batchId);
    if (group) group.push(row);
    else traceBy.set(row.batchId, [row]);
  }
  const batchList: StockBatch[] = batches.map(b => {
    const quantity = n(b.quantity), got = receivedBy.get(b.id);
    return { id: b.id, productId: b.product_id, name: b.name, series: b.series, expiry: b.expiry, unit: b.unit, cost: n(b.cost),
      quantity, value: n(b.value), received: Math.max(n(got?.qty ?? 0), quantity), receivedOn: got?.first ?? null, traceCount: traceCounts.get(b.id) ?? 0, trace: traceBy.get(b.id) ?? [] };
  });

  const months = Array.from({ length: 12 }, (_, index) => {
    const date = new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1 - (11 - index), 1));
    return date.toISOString().slice(0, 7);
  });
  const monthlyBy = new Map(monthly.map(row => [row.product_id + row.month, n(row.qty)]));
  const servicesBy = Map.groupBy(services,row => row.product_id);
  const spendBy = new Map(spend.map(row => [row.product_id, row]));
  const byProduct = new Map<string, StockProduct>();
  for (const b of batchList) {
    const current = byProduct.get(b.productId);
    if (current) { current.quantity += b.quantity; current.value += b.value; continue; }
    const s = spendBy.get(b.productId);
    byProduct.set(b.productId, { id: b.productId, name: b.name, unit: b.unit, quantity: b.quantity, value: b.value,
      used30: n(s?.d30 ?? 0), used90: n(s?.d90 ?? 0), used365: n(s?.d365 ?? 0), lastUsed: s?.last ?? null,
      uses90: s?.uses90 ?? 0, firstUsed: s?.first ?? null,
      monthly: months.map(month => ({ month, qty: monthlyBy.get(b.productId + month) ?? 0 })),
      services: (servicesBy.get(b.productId) ?? []).map(row => ({ name: row.name, count: n(row.count) })) });
  }

  return {
    today, batches: batchList, products: [...byProduct.values()],
    moves,
    spent30: spend.reduce((all, row) => all + n(row.c30), 0), spentBefore30: spend.reduce((all, row) => all + n(row.cb30), 0),
    productNames,
  };
}

export async function stockMovements(sql: TransactionSql): Promise<StockMove[]> {
  const moves = await sql<{ id: string; product_id: string; name: string; series: string; unit: string; day: string; delta: number; kind: StockMove["kind"]; amount: string; client: string | null; client_id: string | null; reversal: string | null; reversible: boolean }[]>`
      select m.id, m.kind, b.product_id, p.name, b.series, p.unit, m.recorded_on::text as day, m.quantity_delta::double precision as delta,
        (m.amount_delta_sum)::text as amount, c.name as client, c.id as client_id,
        m.reversal_of as reversal, m.reversal_of is null and not exists (select from glow.stock2_movements where reversal_of = m.id) as reversible
      from glow.stock2_movements m join glow.batches b on b.id = m.batch_id
      join glow.products p on p.id = b.product_id left join glow.clients c on c.id = m.client_id
      order by m.recorded_on desc, m.id`;
  return moves.map(m => ({ id: m.id, kind: m.kind, productId: m.product_id, name: m.name, series: m.series, unit: m.unit, day: m.day, delta: m.delta,
      amount: n(m.amount), client: m.client, clientId: m.client_id, reversible: m.reversible, reversal: m.reversal }));
}

export type TraceRow = StockBatch["trace"][number] & { batchId: string; total: number };

export function stockTrace(sql: TransactionSql, preview: boolean) {
  return sql<TraceRow[]>`
    with used as (
      select m.batch_id,m.visit_id,m.client_id,min(m.recorded_on) as day,(-sum(m.quantity_delta))::double precision as qty
      from glow.stock2_movements m where m.visit_id is not null
      group by m.batch_id,m.visit_id,m.client_id having sum(m.quantity_delta)<0
    ), ranked as (
      select u.*,count(*) over(partition by batch_id)::int as total,
        row_number() over(partition by batch_id order by day desc,visit_id) as position from used u
    )
    select r.batch_id as "batchId", r.visit_id as "visitId", r.client_id as "clientId",
      r.day::text, r.qty, r.total, c.name as client
    from ranked r join glow.clients c on c.id=r.client_id
    where not ${preview}::boolean or r.total<=${inlineTraceLimit} or r.position=1
    order by r.day desc,r.visit_id`;
}
