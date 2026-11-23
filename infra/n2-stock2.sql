begin;

-- Единица старой записи остаётся прежней. Для дробной записи исходное целое
-- выражено в тысячных. Исторические строки получают точный пересчёт без UPDATE.
alter table glow.stock_movements
  add column if not exists in_thousandths boolean not null default false,
  add column if not exists posted_sum bigint,
  add column if not exists stock_reason text check (stock_reason in ('receipt', 'visit', 'loss', 'count')),
  add column if not exists stock_note text not null default '',
  add column if not exists stock_key uuid;
alter table glow.stock_movements
  add column if not exists quantity_milli bigint generated always as
    (quantity_delta::bigint * case when in_thousandths then 1 else 1000 end) stored,
  add column if not exists amount_delta_sum bigint generated always as
    (coalesce(posted_sum, quantity_delta::bigint * unit_cost_sum)) stored;
create unique index if not exists stock2_request on glow.stock_movements(cabinet_id, stock_key);
create index if not exists stock2_batch on glow.stock_movements(cabinet_id, batch_id);
create or replace view glow.stock2_movements with (security_invoker=true) as
  select id, cabinet_id, batch_id, client_id, visit_id, recorded_on, unit_cost_sum, reversal_of,
    quantity_milli, trim_scale(quantity_milli / 1000.0) as quantity_delta, amount_delta_sum,
    coalesce(stock_reason, case when visit_id is null then 'receipt' else 'visit' end) as kind, stock_note
  from glow.stock_movements;

create or replace view glow.stock2_balances with (security_invoker=true) as
  select b.id, b.cabinet_id, b.product_id, b.series, b.expires_on, b.unit_cost_sum, p.name, p.unit,
    coalesce(sum(m.quantity_milli), 0)::bigint as quantity_milli,
    trim_scale(coalesce(sum(m.quantity_milli), 0) / 1000.0) as quantity,
    coalesce(sum(m.amount_delta_sum), 0)::bigint as value_sum
  from glow.batches b join glow.products p on p.id=b.product_id
  left join glow.stock_movements m on m.batch_id=b.id
  group by b.id, p.name, p.unit;
grant select on glow.stock2_movements, glow.stock2_balances to glow_app;
-- Совместимый интерфейс для старых целочисленных вызовов. Дробную часть
-- нельзя предложить как целую единицу; стоимость уже включает её точно.
create or replace view glow.batch_balances with (security_invoker=true) as
  select id, product_id, series, expires_on, unit_cost_sum, name, unit,
    (quantity_milli / 1000)::bigint as quantity, value_sum from glow.stock2_balances;

create or replace function glow.stock2_post(p_batch uuid, p_day date, p_delta bigint, p_kind text,
  p_client uuid default null, p_visit uuid default null, p_reverse uuid default null,
  p_key uuid default null, p_note text default '') returns uuid language plpgsql as $$
declare
  b record;
  original glow.stock_movements%rowtype;
  found_id uuid;
  fractional boolean;
  amount bigint;
begin
  perform glow.lock_cabinet();
  if p_key is not null then
    select id into found_id from glow.stock_movements where stock_key=p_key and batch_id=p_batch
      and quantity_milli=p_delta and stock_reason=p_kind and stock_note=p_note
      and client_id is not distinct from p_client and visit_id is not distinct from p_visit;
    if found then return found_id; end if;
  end if;
  if p_reverse is not null then
    select * into original from glow.stock_movements where id=p_reverse and batch_id=p_batch
      and reversal_of is null and recorded_on<=p_day;
    if not found or (p_delta,p_client,p_visit) is distinct from
      (-original.quantity_milli,original.client_id,original.visit_id) then
      raise exception 'Запись для отмены не найдена.'; end if;
    select id into found_id from glow.stock_movements where reversal_of=p_reverse;
    if found then return found_id; end if;
  end if;
  select * into b from glow.stock2_balances where id=p_batch;
  if not found then raise exception 'Партия не найдена.'; end if;
  if p_day is null or p_delta is null or p_delta=0 or abs(p_delta)>2147483647
     or p_kind is null or p_kind not in ('visit','loss','count','receipt')
     or (p_kind='visit') <> (p_visit is not null) or (p_client is null) <> (p_visit is null) then
    raise exception 'Проверьте количество препарата.'; end if;
  if p_reverse is null and ((p_kind='visit' and (p_delta>0 or b.expires_on<p_day))
    or (p_kind='receipt' and p_delta<0) or (p_kind='loss' and p_delta>0)) then
    raise exception 'Проверьте количество и срок годности партии.'; end if;
  if b.quantity_milli+p_delta<0 then raise exception 'В партии недостаточно препарата.'; end if;
  if p_reverse is not null then
    amount := -original.amount_delta_sum;
  elsif p_delta<0 then
    -- Распределяем оставшуюся стоимость в целых сумах. Последняя доля
    -- забирает остаток округления, обратная запись возвращает исходную сумму.
    amount := -round(b.value_sum::numeric * (-p_delta) / b.quantity_milli);
  else
    amount := round(p_delta::numeric * b.unit_cost_sum / 1000);
  end if;
  fractional := p_delta % 1000 <> 0;
  insert into glow.stock_movements(batch_id, client_id, visit_id, recorded_on,
    quantity_delta, in_thousandths, unit_cost_sum, posted_sum, reversal_of, stock_reason, stock_note, stock_key)
    values (p_batch,p_client,p_visit,p_day,case when fractional then p_delta else p_delta/1000 end,
      fractional,b.unit_cost_sum,amount,p_reverse,p_kind,p_note,p_key) returning id into found_id;
  return found_id;
end $$;

create or replace function glow.stock2_consume(p_batch uuid,p_day date,p_milli bigint,p_client uuid,p_visit uuid)
returns uuid language sql as $$
  select glow.stock2_post(p_batch,p_day,-p_milli,'visit',p_client,p_visit)
$$;

create or replace function glow.finance_totals(
  p_from date, p_to date, p_client uuid default null
) returns table (
  receipts bigint, refunds bigint, cash bigint, revenue bigint, costs bigint,
  after_costs bigint, advance bigint, debt bigint
)
language sql stable as $$
  -- Обратная запись платежа — не возврат клиенту (находки T1 № 3, T3-14): отмена поступления уменьшает
  -- «Поступления», отмена возврата — «Возвраты». Касса, авансы и долги от этого не меняются.
  with entries as (
    select client_id, recorded_on, amount_sum as receipt, 0::bigint as refund, 0::bigint as charge
      from glow.payments where kind = 'receipt' and reversal_of is null
    union all
    select client_id, recorded_on, -amount_sum, 0, 0 from glow.payments where kind = 'refund' and reversal_of is not null
    union all
    select client_id, recorded_on, 0, amount_sum, 0 from glow.payments where kind = 'refund' and reversal_of is null
    union all
    select client_id, recorded_on, 0, -amount_sum, 0 from glow.payments where kind = 'receipt' and reversal_of is not null
    union all
    select client_id, recorded_on, 0, 0, amount_sum from glow.charges
  ), selected as (
    select * from entries where recorded_on <= p_to and (p_client is null or client_id = p_client)
  ), amounts as (
    select coalesce(sum(receipt) filter (where recorded_on >= p_from), 0) as receipts,
      coalesce(sum(refund) filter (where recorded_on >= p_from), 0) as refunds,
      coalesce(sum(charge) filter (where recorded_on >= p_from), 0) as revenue
    from selected
  ), balances as (
    select sum(receipt - refund - charge) as balance from selected group by client_id
  ), obligations as (
    select coalesce(sum(greatest(0, balance)), 0) as advance,
      coalesce(sum(greatest(0, -balance)), 0) as debt from balances
  ), expenses as (
    select coalesce(sum(-amount_delta_sum), 0) as costs
    from glow.stock_movements
    where visit_id is not null and recorded_on between p_from and p_to
      and (p_client is null or client_id = p_client)
  )
  select a.receipts::bigint, a.refunds::bigint, (a.receipts - a.refunds)::bigint, a.revenue::bigint,
    e.costs::bigint, (a.revenue - e.costs)::bigint, o.advance::bigint, o.debt::bigint
  from amounts a cross join expenses e cross join obligations o
$$;

create or replace function glow.reverse_entry(p_ledger text, p_id uuid, p_date date)
returns uuid
language plpgsql as $$
declare
  reversal uuid;
  stock glow.stock_movements%rowtype;

begin
  perform glow.lock_cabinet();
  case p_ledger
    when 'payments' then
      select id into reversal from glow.payments where reversal_of = p_id;
      if found then return reversal; end if;
      insert into glow.payments (client_id, amount_sum, method, kind, visit_id, recorded_on, reversal_of, note)
        select client_id, amount_sum, method, case kind when 'receipt' then 'refund' else 'receipt' end,
          visit_id, p_date, id, 'Обратная запись'
        from glow.payments where id = p_id and reversal_of is null and recorded_on <= p_date
        returning id into reversal;
    when 'charges' then
      select id into reversal from glow.charges where reversal_of = p_id;
      if found then return reversal; end if;
      insert into glow.charges (client_id, visit_id, service_id, recorded_on, amount_sum, reversal_of, note)
        select client_id, visit_id, service_id, p_date, -amount_sum, id, 'Обратная запись'
        from glow.charges where id = p_id and reversal_of is null and recorded_on <= p_date
        returning id into reversal;
    when 'stock' then
      select id into reversal from glow.stock_movements where reversal_of = p_id;
      if found then return reversal; end if;
      select * into stock from glow.stock_movements where id = p_id and reversal_of is null and recorded_on <= p_date;
      if found then
        reversal := glow.stock2_post(stock.batch_id,p_date,-stock.quantity_milli,
          coalesce(stock.stock_reason,case when stock.visit_id is null then 'receipt' else 'visit' end),
          stock.client_id,stock.visit_id,stock.id);
      end if;
    else
      raise exception 'Учётный ряд не найден.' using errcode = 'P0001';
  end case;
  if reversal is null then
    raise exception 'Запись для отмены не найдена.' using errcode = 'P0001';
  end if;
  return reversal;
end;
$$;

commit;
