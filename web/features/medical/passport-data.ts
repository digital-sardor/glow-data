import type { TransactionSql } from "postgres";

type Procedure = {
  name: string;
  care: string;
  since: string | null;
  until: string | null;
  source: "agreed" | "saved" | "current";
  snapshot: boolean;
};
type Material = { name: string; series: string; unit: string; milli: string };
export type PassportVisit = { id: string; day: string; procedures: Procedure[]; materials: Material[] };

export function passportVisits(sql: TransactionSql, clientId: string) {
  return sql<PassportVisit[]>`select v.id,v.visited_on::text as day,coalesce(proc.lines,'[]') as procedures,
    coalesce(stock.lines,'[]') as materials
    from glow.visits v
    left join lateral (
      select jsonb_agg(jsonb_build_object('name',coalesce(e.service_name,s.name,nullif(ch.note,''),'Процедура'),
        'care',case when e.visit_id is not null then e.aftercare else coalesce(p.after_note,'') end,
        'since',case when e.visit_id is not null then e.repeat_from else coalesce(ag.window_from,v.visited_on+p.repeat_from_days) end,
        'until',case when e.visit_id is not null then e.repeat_to else coalesce(ag.window_to,v.visited_on+p.repeat_to_days) end,
        'source',case when e.agreed or (e.visit_id is null and ag.window_from is not null) then 'agreed'
          when e.visit_id is null then 'current' else 'saved' end,'snapshot',e.visit_id is not null) order by ch.id) as lines
      from glow.charges ch left join glow.services s on s.id=ch.service_id
      left join glow.medical_passport_entries e on e.visit_id=v.id and e.service_id=ch.service_id
      left join glow.service_passports p on p.service_id=ch.service_id
      left join lateral (select ag.window_from,ag.window_to from glow.agreements ag
        where ag.visit_id=v.id and ag.window_from is not null
          and not exists(select from glow.payment_dues d where d.agreement_id=ag.id)
        order by ag.window_from,ag.id limit 1) ag on true
      where ch.visit_id=v.id and ch.reversal_of is null and not exists(select from glow.charges r where r.reversal_of=ch.id)
    ) proc on true
    left join lateral (
      select jsonb_agg(jsonb_build_object('name',m.name,'series',m.series,'unit',m.unit,'milli',m.total::text)
        order by m.name,m.series,m.batch_id) as lines from (
        select p.name,b.series,p.unit,b.id as batch_id,sum(-x.quantity_milli) as total
        from glow.stock_movements x join glow.batches b on b.id=x.batch_id join glow.products p on p.id=b.product_id
        where x.visit_id=v.id group by p.name,b.series,p.unit,b.id having sum(-x.quantity_milli)>0
      ) m
    ) stock on true where v.client_id=${clientId} order by v.visited_on desc,v.created_at desc,v.id`;
}
