begin;

-- Serialize practice writes per cabinet. The lock lasts only for the current transaction.
create or replace function glow.lock_cabinet() returns void
language sql as $$
  select pg_advisory_xact_lock(hashtextextended(glow.current_cabinet()::text, 0))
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
    select coalesce(sum(-quantity_delta::bigint * unit_cost_sum), 0) as costs
    from glow.stock_movements
    where visit_id is not null and recorded_on between p_from and p_to
      and (p_client is null or client_id = p_client)
  )
  select a.receipts::bigint, a.refunds::bigint, (a.receipts - a.refunds)::bigint, a.revenue::bigint,
    e.costs::bigint, (a.revenue - e.costs)::bigint, o.advance::bigint, o.debt::bigint
  from amounts a cross join expenses e cross join obligations o
$$;

create or replace view glow.batch_balances with (security_invoker = true) as
  select b.id, b.product_id, b.series, b.expires_on, b.unit_cost_sum, p.name, p.unit,
    coalesce(sum(m.quantity_delta), 0) as quantity,
    coalesce(sum(m.quantity_delta::bigint * m.unit_cost_sum), 0)::bigint as value_sum
  from glow.batches b join glow.products p on p.id = b.product_id
  left join glow.stock_movements m on m.batch_id = b.id
  group by b.id, p.name, p.unit;

grant select on glow.batch_balances to glow_app;

-- Обратные записи уже имеют противоположный вид платежа. Учитываем все даты и способы оплаты.
create or replace function glow.refundable_sum(p_client uuid) returns numeric
language sql stable as $$
  select greatest(0, coalesce(sum(case kind when 'receipt' then amount_sum else -amount_sum end), 0))
    from glow.payments where client_id = p_client
$$;

create or replace function glow.record_payment(
  p_client uuid, p_date date, p_amount bigint, p_method text, p_kind text, p_key uuid,
  p_visit uuid default null, p_note text default ''
) returns uuid
language plpgsql as $$
declare
  previous glow.payments%rowtype;
  payment_id uuid;
  refundable numeric;
begin
  perform glow.lock_cabinet();
  if p_key is null or p_amount is null or p_amount <= 0 then
    raise exception 'Укажите положительную сумму платежа.' using errcode = 'P0001';
  end if;
  select * into previous from glow.payments where request_key = p_key;
  if found then
    if (previous.client_id, previous.amount_sum, previous.method, previous.kind, previous.visit_id, previous.note)
       is distinct from (p_client, p_amount, p_method, p_kind, p_visit, p_note) then
      raise exception 'Этот платёж уже сохранён. Откройте форму заново.' using errcode = 'P0001';
    end if;
    return previous.id;
  end if;
  if p_kind = 'refund' then
    refundable := glow.refundable_sum(p_client);
    if p_amount > refundable then
      raise exception 'Сумма возврата больше оставшихся оплат клиентки. Можно вернуть до % сум.',
        replace(to_char(refundable, 'FM999,999,999,999,999,999,990'), ',', ' ') using errcode = 'P0001';
    end if;
  end if;
  insert into glow.payments (client_id, recorded_on, amount_sum, method, kind, request_key, visit_id, note)
    values (p_client, p_date, p_amount, p_method, p_kind, p_key, p_visit, p_note)
    returning id into payment_id;
  return payment_id;
end;
$$;

create or replace function glow.move_stock(
  p_batch uuid, p_date date, p_quantity integer, p_client uuid default null, p_visit uuid default null
) returns uuid
language plpgsql as $$
declare
  batch record;
  movement_id uuid;
begin
  perform glow.lock_cabinet();
  select * into batch from glow.batch_balances where id = p_batch;
  if not found then
    raise exception 'Партия не найдена.' using errcode = 'P0001';
  end if;
  if p_quantity is null or p_quantity = 0 or (p_quantity < 0) <> (p_visit is not null) then
    raise exception 'Проверьте количество препарата.' using errcode = 'P0001';
  end if;
  if p_quantity < 0 and (batch.quantity < -p_quantity::bigint or batch.expires_on < p_date) then
    raise exception 'В партии недостаточно препарата или истёк срок годности.' using errcode = 'P0001';
  end if;
  insert into glow.stock_movements (batch_id, client_id, visit_id, recorded_on, quantity_delta, unit_cost_sum)
    values (p_batch, p_client, p_visit, p_date, p_quantity, batch.unit_cost_sum)
    returning id into movement_id;
  return movement_id;
end;
$$;

create or replace function glow.close_appointment_dated(
  p_appointment uuid, p_key uuid, p_date date, p_service uuid, p_price bigint, p_discount bigint,
  p_batch uuid, p_quantity integer, p_received bigint, p_method text, p_advance bigint, p_notes text, p_paid_on date
) returns table (visit_id uuid, created boolean)
language plpgsql as $$
declare
  appointment glow.appointments%rowtype;
  existing glow.visits%rowtype;
  new_visit uuid;
  available bigint;
  applied bigint;
  net_price bigint := p_price - p_discount;
begin
  perform glow.lock_cabinet();
  select * into appointment from glow.appointments where id = p_appointment;
  if not found then
    raise exception 'Запись не найдена.' using errcode = 'P0001';
  end if;
  select * into existing from glow.visits where appointment_id = p_appointment;
  if found then return query select existing.id, false; return; end if;
  if p_key is null or exists (select from glow.visits where request_key = p_key) then
    raise exception 'Откройте форму завершения заново.' using errcode = 'P0001';
  end if;
  if p_price is null or p_discount is null or p_received is null or p_advance is null or
      net_price < 0 or least(p_price, p_discount, p_received, p_advance) < 0 then
    raise exception 'Проверьте цену, скидку и оплату.' using errcode = 'P0001';
  end if;
  if p_advance > 0 then
    -- Аванс — на сегодня: приём задним числом (дата записи) гасит долг тем авансом, что есть у клиента сейчас.
    select advance into available from glow.finance_totals(p_date, greatest(p_date, glow.business_date()), appointment.client_id);
    applied := least(available, greatest(net_price - p_received, 0));
    if p_advance <> applied then
      raise exception 'При такой оплате из аванса засчитывается % сум.', applied using errcode = 'P0001';
    end if;
  end if;
  if not exists (select from glow.services where id = p_service) then
    raise exception 'Укажите услугу.' using errcode = 'P0001';
  end if;
  if (p_batch is null and p_quantity <> 0) or (p_batch is not null and p_quantity <= 0) then
    raise exception 'Выберите партию и количество препарата.' using errcode = 'P0001';
  end if;

  insert into glow.visits (client_id, visited_on, appointment_id, request_key, notes)
    values (appointment.client_id, p_date, appointment.id, p_key, p_notes) returning id into new_visit;
  insert into glow.charges (client_id, visit_id, service_id, recorded_on, amount_sum, discount_sum)
    values (appointment.client_id, new_visit, p_service, p_date, net_price, p_discount);
  if p_batch is not null then
    perform glow.move_stock(p_batch, p_date, -p_quantity, appointment.client_id, new_visit);
  end if;
  if p_received > 0 then
    if p_paid_on is null or p_paid_on<p_date or p_paid_on>greatest(p_date,glow.business_date()) then
      raise exception 'Проверьте дату получения денег.'; end if;
    perform glow.record_payment(appointment.client_id, p_paid_on, p_received, p_method, 'receipt', p_key, new_visit);
  end if;
  update glow.plan_steps set status = 'done' where id = appointment.plan_step_id;
  return query select new_visit, true;
end;
$$;

-- Historical callers explicitly record the receipt on the visit date.
create or replace function glow.close_appointment(
  p_appointment uuid, p_key uuid, p_date date, p_service uuid, p_price bigint, p_discount bigint,
  p_batch uuid, p_quantity integer, p_received bigint, p_method text, p_advance bigint, p_notes text
) returns table(visit_id uuid, created boolean)
language sql as $$
 select * from glow.close_appointment_dated(p_appointment,p_key,p_date,p_service,p_price,p_discount,
   p_batch,p_quantity,p_received,p_method,p_advance,p_notes,p_date)
$$;

create or replace function glow.reverse_entry(p_ledger text, p_id uuid, p_date date)
returns uuid
language plpgsql as $$
declare
  reversal uuid;
  stock glow.stock_movements%rowtype;
  available bigint;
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
        select quantity into available from glow.batch_balances where id = stock.batch_id;
        if available - stock.quantity_delta < 0 then
          raise exception 'Отмена прихода уменьшит остаток партии ниже нуля.' using errcode = 'P0001';
        end if;
        insert into glow.stock_movements (batch_id, client_id, visit_id, recorded_on, quantity_delta, unit_cost_sum, reversal_of)
          values (stock.batch_id, stock.client_id, stock.visit_id, p_date, -stock.quantity_delta, stock.unit_cost_sum, stock.id)
          returning id into reversal;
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
