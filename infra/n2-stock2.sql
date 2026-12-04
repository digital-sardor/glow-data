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

create table if not exists glow.stock2_vials (
  cabinet_id uuid not null default glow.current_cabinet(),
  id uuid not null default gen_random_uuid(),
  batch_id uuid not null,
  opened_on date not null,
  use_through date not null check(use_through>=opened_on),
  initial_milli bigint not null check(initial_milli between 1 and 2147483647),
  primary key(cabinet_id,id), unique(cabinet_id,batch_id,id),
  foreign key(cabinet_id,batch_id) references glow.batches(cabinet_id,id)
);
create table if not exists glow.stock2_draws (
  cabinet_id uuid not null default glow.current_cabinet(),
  batch_id uuid not null,
  vial_id uuid not null,
  movement_id uuid not null,
  delta_milli bigint not null check(delta_milli<>0),
  primary key(cabinet_id,movement_id,vial_id),
  foreign key(cabinet_id,batch_id,vial_id) references glow.stock2_vials(cabinet_id,batch_id,id),
  foreign key(cabinet_id,batch_id,movement_id) references glow.stock_movements(cabinet_id,batch_id,id)
);
create index if not exists stock2_draws_vial on glow.stock2_draws(cabinet_id,vial_id);
alter table glow.stock_movements add column if not exists loss_vial_id uuid;
do $$ begin
  if not exists(select from pg_constraint where conrelid='glow.stock_movements'::regclass and conname='stock2_loss_vial_fk') then
    alter table glow.stock_movements add constraint stock2_loss_vial_fk foreign key(cabinet_id,batch_id,loss_vial_id)
      references glow.stock2_vials(cabinet_id,batch_id,id);
  end if;
end $$;
create table if not exists glow.stock2_minimums (
  cabinet_id uuid not null default glow.current_cabinet(),
  product_id uuid not null,
  min_milli bigint not null check(min_milli between 0 and 2147483647),
  primary key(cabinet_id,product_id),
  foreign key(cabinet_id,product_id) references glow.products(cabinet_id,id)
);

do $$ declare t text; begin
  foreach t in array array['stock2_vials','stock2_draws','stock2_minimums'] loop
    execute format('alter table glow.%I enable row level security',t);
    if not exists(select from pg_policies where schemaname='glow' and tablename=t and policyname='cabinet_access') then
      execute format('create policy cabinet_access on glow.%I to glow_app using(cabinet_id=glow.current_cabinet())',t);
    end if;
    execute format('grant select, insert on glow.%I to glow_app',t);
  end loop;
end $$;
grant update(min_milli) on glow.stock2_minimums to glow_app;
create or replace trigger stock2_immutable_draw before update or delete on glow.stock2_draws
for each row execute function glow.reject_ledger_edit();

create or replace view glow.stock2_vial_balances with (security_invoker=true) as
  select v.cabinet_id,v.id,v.batch_id,v.opened_on,v.use_through,v.initial_milli,
    (v.initial_milli+coalesce(sum(d.delta_milli),0))::bigint as remaining
  from glow.stock2_vials v left join glow.stock2_draws d on (d.cabinet_id,d.vial_id)=(v.cabinet_id,v.id)
  group by v.cabinet_id,v.id;
grant select on glow.stock2_vial_balances to glow_app;

create or replace view glow.stock2_portions with (security_invoker=true) as
  select b.id as batch_id,b.product_id,b.expires_on as expiry,
    (b.quantity_milli-coalesce(v.reserved,0))::bigint as milli, null::date as opened_on
  from glow.stock2_balances b left join (
    select batch_id,sum(remaining) as reserved from glow.stock2_vial_balances group by batch_id
  ) v on v.batch_id=b.id
  union all
  select v.batch_id,b.product_id,v.use_through,v.remaining,v.opened_on
  from glow.stock2_vial_balances v join glow.batches b on b.id=v.batch_id;
grant select on glow.stock2_portions to glow_app;

-- Отдельные порции одной партии могут иметь разные сроки. Вскрытие само по себе
-- не списывает препарат и не создаёт себестоимость.
create or replace function glow.stock2_open(p_batch uuid,p_day date,p_days integer,p_milli bigint,p_key uuid)
returns uuid language plpgsql as $$
declare b record; previous glow.stock2_vials%rowtype; held bigint;
begin
  perform glow.lock_cabinet();
  select * into b from glow.stock2_balances where id=p_batch;
  if not found then raise exception 'Партия не найдена.'; end if;
  if p_key is null or p_milli is null or p_milli<=0 or p_days is null or p_days not between 1 and 3650
    or p_day is null or p_day>glow.business_date() or p_day>b.expires_on then
    raise exception 'Проверьте дату вскрытия, объём и срок с упаковки.'; end if;
  select * into previous from glow.stock2_vials where id=p_key;
  if found then
    if (previous.batch_id,previous.opened_on,previous.initial_milli,previous.use_through)
       is distinct from (p_batch,p_day,p_milli,least(b.expires_on,p_day+p_days-1)) then
      raise exception 'Обновите форму вскрытия.'; end if;
    return previous.id;
  end if;
  select coalesce(sum(remaining),0) into held from glow.stock2_vial_balances where batch_id=p_batch;
  if p_milli>b.quantity_milli-held then raise exception 'Недостаточно невскрытого препарата.'; end if;
  insert into glow.stock2_vials(id,batch_id,opened_on,use_through,initial_milli)
    values(p_key,p_batch,p_day,least(b.expires_on,p_day+p_days-1),p_milli);
  return p_key;
end $$;

-- Применяется и при старом целочисленном закрытии. Все операции кабинета
-- последовательно проходят через glow.lock_cabinet().
create or replace function glow.stock2_allocate() returns trigger language plpgsql as $$
declare v record; need bigint; drawn bigint; total bigint; reserved bigint;
begin
  if not exists(select from glow.stock2_vials where batch_id=new.batch_id) then
    if new.loss_vial_id is not null then raise exception 'Вскрытый флакон не найден.'; end if;
    return null;
  end if;
  if new.reversal_of is not null then
    insert into glow.stock2_draws(batch_id,vial_id,movement_id,delta_milli)
      select batch_id,vial_id,new.id,-delta_milli from glow.stock2_draws where movement_id=new.reversal_of;
  elsif new.loss_vial_id is not null then
    select * into v from glow.stock2_vial_balances where id=new.loss_vial_id and batch_id=new.batch_id;
    if not found or new.recorded_on<v.opened_on or new.quantity_milli>=0 or -new.quantity_milli>v.remaining then
      raise exception 'Проверьте остаток выбранного флакона.'; end if;
    insert into glow.stock2_draws(batch_id,vial_id,movement_id,delta_milli)
      values(new.batch_id,v.id,new.id,new.quantity_milli);
  elsif new.quantity_milli<0 then
    need := -new.quantity_milli;
    for v in select * from glow.stock2_vial_balances where batch_id=new.batch_id and remaining>0
      and opened_on<=new.recorded_on and (new.stock_reason='count' or use_through>=new.recorded_on)
      order by use_through,opened_on,id loop
      drawn := least(v.remaining,need);
      insert into glow.stock2_draws(batch_id,vial_id,movement_id,delta_milli) values(new.batch_id,v.id,new.id,-drawn);
      need := need-drawn;
      exit when need=0;
    end loop;
  end if;
  if exists(select from glow.stock2_vial_balances where batch_id=new.batch_id and remaining not between 0 and initial_milli)
    then raise exception 'Сначала исправьте связанные списания флакона.'; end if;
  select quantity_milli into total from glow.stock2_balances where id=new.batch_id;
  select sum(remaining) into reserved from glow.stock2_vial_balances where batch_id=new.batch_id;
  if total<reserved then raise exception 'Недостаточно пригодного препарата с учётом вскрытых флаконов.'; end if;
  return null;
end $$;
create or replace trigger stock2_allocate after insert on glow.stock_movements for each row execute function glow.stock2_allocate();

create or replace function glow.stock2_write_value(p_batch uuid, p_day date, p_delta bigint, p_kind text,
  p_client uuid, p_visit uuid, p_reverse uuid, p_key uuid, p_note text, p_vial uuid, p_value bigint) returns uuid language plpgsql as $$
declare
  b record;
  original glow.stock_movements%rowtype;
  found_id uuid;
  fractional boolean;
  amount bigint;
begin
  perform glow.lock_cabinet();
  if p_key is not null then
    select id into found_id from glow.stock_movements where stock_key=p_key and batch_id=p_batch and recorded_on=p_day
      and quantity_milli=p_delta and stock_reason=p_kind and stock_note=p_note
      and (p_value is null or amount_delta_sum=p_value) and loss_vial_id is not distinct from p_vial and client_id is not distinct from p_client and visit_id is not distinct from p_visit;
    if found then return found_id; end if;
    if exists(select from glow.stock_movements where stock_key=p_key) then
      raise exception 'По этому ключу уже сохранено другое движение. Обновите форму.';
    end if;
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
  if p_day is null or p_delta is null or p_delta=0 or abs((case when p_delta%1000=0 then p_delta/1000 else p_delta end)::numeric)>2147483647
     or p_kind is null or p_kind not in ('visit','loss','count','receipt')
     or (p_kind='visit') <> (p_visit is not null) or (p_client is null) <> (p_visit is null) then
    raise exception 'Проверьте количество препарата.'; end if;
  if p_reverse is null and ((p_kind='visit' and (p_delta>0 or b.expires_on<p_day))
    or (p_kind='receipt' and p_delta<0) or (p_kind='loss' and p_delta>0)) then
    raise exception 'Проверьте количество и срок годности партии.'; end if;
  if b.quantity_milli+p_delta<0 then raise exception 'В партии недостаточно препарата.'; end if;
  if p_value is not null then
    if p_kind<>'receipt' or p_reverse is not null or p_value<0 or p_delta<=0 then raise exception 'Проверьте сумму прихода.'; end if;
    amount := p_value;
  elsif p_reverse is not null then
    amount := -original.amount_delta_sum;
    if b.value_sum+amount<0 or (b.quantity_milli+p_delta=0 and b.value_sum+amount<>0) then
      raise exception 'Сначала отмените последующие движения партии, чтобы восстановить её точную стоимость.';
    end if;
  elsif p_delta<0 then
    -- Распределяем оставшуюся стоимость в целых сумах. Последняя доля
    -- забирает остаток округления, обратная запись возвращает исходную сумму.
    amount := -round(b.value_sum::numeric * (-p_delta) / b.quantity_milli);
  else
    amount := round(p_delta::numeric * b.unit_cost_sum / 1000);
  end if;
  fractional := p_delta % 1000 <> 0;
  insert into glow.stock_movements(batch_id, client_id, visit_id, recorded_on,
    quantity_delta, in_thousandths, unit_cost_sum, posted_sum, reversal_of, stock_reason, stock_note, stock_key, loss_vial_id)
    values (p_batch,p_client,p_visit,p_day,case when fractional then p_delta else p_delta/1000 end,
      fractional,b.unit_cost_sum,amount,p_reverse,p_kind,p_note,p_key,p_vial) returning id into found_id;
  return found_id;
end $$;

create or replace function glow.stock2_write(p_batch uuid, p_day date, p_delta bigint, p_kind text,
  p_client uuid default null, p_visit uuid default null, p_reverse uuid default null,
  p_key uuid default null, p_note text default '', p_vial uuid default null)
returns uuid language sql as $$
  select glow.stock2_write_value(p_batch,p_day,p_delta,p_kind,p_client,p_visit,p_reverse,p_key,p_note,p_vial,null)
$$;

create or replace function glow.stock2_receive_valued(p_batch uuid,p_day date,p_milli bigint,p_sum bigint,p_key uuid,p_note text default '')
returns uuid language plpgsql as $$
begin
  if p_key is null or p_sum is null or p_sum<0 then raise exception 'Укажите сумму и ключ прихода.'; end if;
  return glow.stock2_write_value(p_batch,p_day,p_milli,'receipt',null,null,null,p_key,p_note,null,p_sum);
end $$;

create or replace function glow.stock2_post(p_batch uuid,p_day date,p_delta bigint,p_kind text,
  p_client uuid default null,p_visit uuid default null,p_reverse uuid default null,p_key uuid default null,p_note text default '')
returns uuid language sql as $$
  select glow.stock2_write(p_batch,p_day,p_delta,p_kind,p_client,p_visit,p_reverse,p_key,p_note)
$$;

create or replace function glow.stock2_loss(p_vial uuid,p_milli bigint,p_note text,p_key uuid)
returns uuid language plpgsql as $$
declare batch uuid;
begin
  perform glow.lock_cabinet();
  select batch_id into batch from glow.stock2_vials where id=p_vial;
  if not found then raise exception 'Вскрытый флакон не найден.'; end if;
  if p_milli<=0 or p_key is null or nullif(btrim(p_note),'') is null then raise exception 'Укажите потери и причину.'; end if;
  return glow.stock2_write(batch,glow.business_date(),-p_milli,'loss',null,null,null,p_key,p_note,p_vial);
end $$;

create or replace function glow.stock2_consume(p_batch uuid,p_day date,p_milli bigint,p_client uuid,p_visit uuid)
returns uuid language sql as $$
  select glow.stock2_post(p_batch,p_day,-p_milli,'visit',p_client,p_visit)
$$;

-- Прежний вход по-прежнему принимает целые единицы и пишет в тот же журнал.
-- Если до него уже тратили дробно, он должен распределить реальную стоимость остатка.
create or replace function glow.move_stock(
  p_batch uuid, p_date date, p_quantity integer, p_client uuid default null, p_visit uuid default null
) returns uuid language plpgsql as $$
declare b record;
begin
  perform glow.lock_cabinet();
  select * into b from glow.stock2_balances where id=p_batch;
  if not found then raise exception 'Партия не найдена.'; end if;
  if p_quantity is null or p_quantity=0 or (p_quantity<0)<>(p_visit is not null) then
    raise exception 'Проверьте количество препарата.'; end if;
  if p_quantity<0 and (b.quantity_milli < -p_quantity::bigint*1000 or b.expires_on<p_date) then
    raise exception 'В партии недостаточно препарата или истёк срок годности.'; end if;
  return glow.stock2_post(p_batch,p_date,p_quantity::bigint*1000,case when p_visit is null then 'receipt' else 'visit' end,p_client,p_visit);
end $$;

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
    where (visit_id is not null or (p_client is null and
      (stock_reason='loss' or (stock_reason='count' and (quantity_milli<0) <> (reversal_of is not null)))))
      and recorded_on between p_from and p_to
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

-- Пересчёт хранит снимок и фактически найденное количество, в том числе при нулевой разнице.
create table if not exists glow.stock2_counts (
  cabinet_id uuid not null default glow.current_cabinet(),
  id uuid not null,
  batch_id uuid not null,
  expected_milli bigint not null,
  counted_milli bigint not null check(counted_milli>=0),
  movement_id uuid,
  note text not null,
  recorded_on date not null default glow.business_date(),
  primary key(cabinet_id,id),
  foreign key(cabinet_id,batch_id) references glow.batches(cabinet_id,id),
  foreign key(cabinet_id,batch_id,movement_id) references glow.stock_movements(cabinet_id,batch_id,id)
);
create table if not exists glow.stock2_suppliers (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  id uuid not null default gen_random_uuid(),
  name text not null check(length(btrim(name)) between 1 and 160),
  contact text not null default '' check(length(contact)<=160),
  primary key(cabinet_id,id)
);
create unique index if not exists stock2_supplier_name on glow.stock2_suppliers(cabinet_id,lower(btrim(name)));
create table if not exists glow.stock2_sources (
  cabinet_id uuid not null default glow.current_cabinet(),
  batch_id uuid not null,
  movement_id uuid not null,
  supplier_id uuid not null,
  primary key(cabinet_id,movement_id),
  foreign key(cabinet_id,batch_id,movement_id) references glow.stock_movements(cabinet_id,batch_id,id),
  foreign key(cabinet_id,supplier_id) references glow.stock2_suppliers(cabinet_id,id)
);
create table if not exists glow.stock2_reactions (
  cabinet_id uuid not null default glow.current_cabinet(),
  id uuid not null,
  batch_id uuid not null,
  movement_id uuid not null,
  observed_on date not null,
  note text not null check(length(btrim(note)) between 1 and 1000),
  primary key(cabinet_id,id),
  foreign key(cabinet_id,batch_id,movement_id) references glow.stock_movements(cabinet_id,batch_id,id)
);
create index if not exists stock2_reaction_batch on glow.stock2_reactions(cabinet_id,batch_id,observed_on);

do $$ declare t text; begin
  foreach t in array array['stock2_counts','stock2_suppliers','stock2_sources','stock2_reactions'] loop
    execute format('alter table glow.%I enable row level security',t);
    if not exists(select from pg_policies where schemaname='glow' and tablename=t and policyname='cabinet_access') then
      execute format('create policy cabinet_access on glow.%I to glow_app using(cabinet_id=glow.current_cabinet())',t);
    end if;
    execute format('grant select, insert on glow.%I to glow_app',t);
  end loop;
end $$;

create or replace function glow.stock2_count(p_batch uuid,p_expected bigint,p_counted bigint,p_note text,p_key uuid)
returns uuid language plpgsql as $$
declare current_qty bigint; movement uuid; previous glow.stock2_counts%rowtype;
begin
  perform glow.lock_cabinet();
  select * into previous from glow.stock2_counts where id=p_key;
  if found then
    if (previous.batch_id,previous.expected_milli,previous.counted_milli,previous.note)
      is distinct from (p_batch,p_expected,p_counted,p_note) then raise exception 'Обновите форму пересчёта.'; end if;
    return previous.movement_id;
  end if;
  if p_key is null or p_counted is null or p_counted not between 0 and 2147483647 or nullif(btrim(p_note),'') is null then
    raise exception 'Укажите фактический остаток и причину.'; end if;
  select quantity_milli into current_qty from glow.stock2_balances where id=p_batch;
  if not found then raise exception 'Партия не найдена.'; end if;
  if current_qty is distinct from p_expected then raise exception 'Остаток уже изменился. Обновите страницу и пересчитайте партию.'; end if;
  if p_counted<>current_qty then
    movement := glow.stock2_post(p_batch,glow.business_date(),p_counted-current_qty,'count',null,null,null,p_key,p_note);
  end if;
  insert into glow.stock2_counts(id,batch_id,expected_milli,counted_milli,movement_id,note)
    values(p_key,p_batch,p_expected,p_counted,movement,p_note);
  return movement;
end $$;

create or replace function glow.stock2_link_supplier(p_move uuid,p_supplier uuid) returns void language plpgsql as $$
declare batch uuid; existing uuid;
begin
  perform glow.lock_cabinet();
  select m.batch_id into batch from glow.stock2_movements m where m.id=p_move and m.kind='receipt'
    and m.reversal_of is null and not exists(select from glow.stock_movements r where r.reversal_of=m.id);
  if not found then raise exception 'Действующий приход не найден.'; end if;
  if not exists(select from glow.stock2_suppliers where id=p_supplier) then raise exception 'Поставщик не найден.'; end if;
  select supplier_id into existing from glow.stock2_sources where movement_id=p_move;
  if found then
    if existing<>p_supplier then raise exception 'У прихода уже указан поставщик.'; end if;
    return;
  end if;
  insert into glow.stock2_sources(batch_id,movement_id,supplier_id) values(batch,p_move,p_supplier);
end $$;

create or replace function glow.stock2_react(p_move uuid,p_day date,p_note text,p_key uuid) returns uuid language plpgsql as $$
declare m record; previous glow.stock2_reactions%rowtype;
begin
  perform glow.lock_cabinet();
  select * into previous from glow.stock2_reactions where id=p_key;
  if found then
    if (previous.movement_id,previous.observed_on,previous.note) is distinct from (p_move,p_day,p_note)
      then raise exception 'Обновите форму наблюдения.'; end if;
    return p_key;
  end if;
  select s.batch_id,s.recorded_on into m from glow.stock2_movements s where s.id=p_move and s.kind='visit'
    and s.quantity_milli<0 and s.reversal_of is null and not exists(select from glow.stock_movements r where r.reversal_of=s.id);
  if not found then raise exception 'Списание на приёме не найдено или отменено.'; end if;
  if p_key is null or p_day is null or p_day not between m.recorded_on and glow.business_date() or nullif(btrim(p_note),'') is null
    then raise exception 'Укажите наблюдение и дату между приёмом и сегодняшним днём.'; end if;
  insert into glow.stock2_reactions(id,batch_id,movement_id,observed_on,note) values(p_key,m.batch_id,p_move,p_day,p_note);
  return p_key;
end $$;

commit;
