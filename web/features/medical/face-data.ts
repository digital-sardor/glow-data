import type { TransactionSql } from "postgres";
import type { MapProduct } from "./face-zones";

export function mapProducts(sql: TransactionSql, appointmentId: string) {
  return sql<MapProduct[]>`select p.id,p.name,p.unit,m.amounts as current,m.revision,
    last.amounts as previous,last.day as "previousDay",case when v.id is not null then coalesce(used.qty,0)::text end as used
    from glow.appointments a cross join glow.products p
    left join glow.visits v on v.appointment_id=a.id
    left join glow.medical_face_maps m on m.appointment_id=a.id and m.product_id=p.id
    left join lateral (
      select sum(-x.quantity_milli) as qty from glow.stock_movements x join glow.batches b on b.id=x.batch_id
      where x.visit_id=v.id and b.product_id=p.id
    ) used on true
    left join lateral (
      select h.amounts,pv.visited_on::text as day from glow.medical_face_maps h
      join glow.appointments pa on pa.id=h.appointment_id join glow.visits pv on pv.appointment_id=pa.id
      where h.client_id=a.client_id and h.product_id=p.id and pa.id<>a.id
        and (pv.visited_on,pa.scheduled_at,pa.id)<(coalesce(v.visited_on,a.scheduled_on),a.scheduled_at,a.id)
      order by pv.visited_on desc,pa.scheduled_at desc,pa.id desc limit 1
    ) last on true where a.id=${appointmentId} and (v.id is null or used.qty>0 or m.appointment_id is not null)
    order by (m.appointment_id is not null) desc,(last.day is not null) desc,p.name,p.id`;
}
