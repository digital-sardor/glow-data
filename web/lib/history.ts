import type { TransactionSql } from "postgres";
import type { Photo } from "./photo-metadata";

export type Visit = {
  id: string; day: string; notes: string;
  services: { id: string; name: string; amount: string; reversed: boolean }[];
  stock: { id: string; name: string; unit: string; series: string; quantity: number; reversed: boolean }[];
  photos: Photo[];
};

export function visitHistory(sql: TransactionSql, clientId: string, visitId: string | null = null, before: string | null = null, limit: number | null = null) {
  return sql<Visit[]>`
    select v.id, v.visited_on::text as day, v.notes, coalesce(s.lines, '[]') as services,
      coalesce(m.lines, '[]') as stock, coalesce(p.lines, '[]') as photos
    from glow.visits v
    left join lateral (
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', coalesce(s.name, c.note), 'amount', c.amount_sum::text,
        'reversed', exists (select from glow.charges where reversal_of = c.id)) order by c.id) as lines
      from glow.charges c left join glow.services s on s.id = c.service_id
      where c.visit_id = v.id and c.reversal_of is null
    ) s on true
    left join lateral (
      select jsonb_agg(jsonb_build_object('id', m.id, 'name', p.name, 'unit', p.unit, 'series', b.series,
        'quantity', -m.quantity_delta, 'reversed', exists (select from glow.stock2_movements where reversal_of = m.id))
        order by m.id) as lines
      from glow.stock2_movements m join glow.batches b on b.id = m.batch_id join glow.products p on p.id = b.product_id
      where m.visit_id = v.id and m.reversal_of is null
    ) m on true
    left join lateral (
      select jsonb_agg(jsonb_build_object('id', p.id, 'kind', p.kind, 'angle', p.angle, 'thumbHash', p.thumb_hash) order by case p.kind when 'before' then 0 when 'after' then 1 else 2 end, p.created_at, p.id) as lines
      from glow.photos p where p.visit_id = v.id and p.uploaded_at is not null
    ) p on true
    where v.client_id = ${clientId} and (${visitId}::uuid is null or v.id = ${visitId})
      and (${before}::date is null or v.visited_on <= ${before})
    order by v.visited_on desc, v.created_at desc, v.id limit ${limit}`;
}
