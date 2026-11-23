begin;

create table if not exists glow.expense_rules (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  category text not null check (length(trim(category)) between 1 and 80),
  amount_sum bigint not null check (amount_sum between 1 and 1000000000),
  fixed boolean not null,
  cadence text not null check (cadence in ('monthly','workday')),
  starts_on date not null,
  stopped_on date,
  unique (cabinet_id,id)
);

create table if not exists glow.expenses (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  recorded_on date not null,
  category text not null check (length(trim(category)) between 1 and 80),
  amount_sum bigint not null,
  fixed boolean not null default false,
  request_key uuid not null default gen_random_uuid(),
  rule_id uuid,
  reversal_of uuid,
  check ((reversal_of is null and amount_sum between 1 and 1000000000)
      or (reversal_of is not null and amount_sum between -1000000000 and -1)),
  unique (cabinet_id,id),
  unique (cabinet_id,request_key),
  unique (cabinet_id,reversal_of),
  unique (cabinet_id,rule_id,recorded_on),
  foreign key (cabinet_id,rule_id) references glow.expense_rules(cabinet_id,id),
  foreign key (cabinet_id,reversal_of) references glow.expenses(cabinet_id,id)
);
alter table glow.expense_rules add column if not exists cash_paid boolean not null default false;
alter table glow.expenses add column if not exists cash_paid boolean not null default false;
create index if not exists expenses_by_day on glow.expenses(cabinet_id,recorded_on);

create table if not exists glow.profit_goals (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  month date not null check (extract(day from month) = 1),
  target_sum bigint not null check (target_sum > 0),
  primary key (cabinet_id,month)
);

do $$
declare relation text;
begin
  foreach relation in array array['expenses','expense_rules','profit_goals'] loop
    execute format('alter table glow.%I enable row level security', relation);
    execute format('drop policy if exists tenant on glow.%I', relation);
    execute format('create policy tenant on glow.%I to glow_app using (cabinet_id = glow.current_cabinet()) with check (cabinet_id = glow.current_cabinet())', relation);
    execute format('grant select, insert on glow.%I to glow_app', relation);
  end loop;
end $$;
grant update(stopped_on) on glow.expense_rules to glow_app;
grant update(target_sum) on glow.profit_goals to glow_app;

create or replace trigger immutable_expense before update or delete on glow.expenses
  for each row execute function glow.reject_ledger_edit();

create or replace function glow.check_expense_reversal() returns trigger language plpgsql as $$
begin
  if new.reversal_of is not null and not exists (
    select 1 from glow.expenses where id = new.reversal_of and cabinet_id = new.cabinet_id
      and reversal_of is null and amount_sum = -new.amount_sum and fixed = new.fixed
      and cash_paid = new.cash_paid and category = new.category and recorded_on <= new.recorded_on and new.rule_id is null
  ) then raise exception 'Проверьте исходный расход и дату отмены.'; end if;
  return new;
end $$;
create or replace trigger valid_expense_reversal before insert on glow.expenses
  for each row execute function glow.check_expense_reversal();

create or replace function glow.reverse_expense(entry uuid, day date) returns uuid language plpgsql as $$
declare result uuid;
begin
  perform glow.lock_cabinet();
  select id into result from glow.expenses where reversal_of = entry;
  if result is null then
    insert into glow.expenses(recorded_on,category,amount_sum,fixed,reversal_of,cash_paid)
      select day,category,-amount_sum,fixed,id,cash_paid from glow.expenses
      where id = entry and reversal_of is null and recorded_on <= day and day <= glow.business_date()
      returning id into result;
    if result is null then raise exception 'Расход для отмены не найден.'; end if;
  end if;
  return result;
end $$;

-- Последний день короткого месяца заменяет 29–31 число. Остановка действует с указанной даты.
create or replace function glow.expense_calendar(first_day date, work_days date[])
returns table(rule_id uuid, day date, amount bigint, category text, fixed boolean) language sql stable as $$
  with days as (
    select first_day + n as day from generate_series(0, (first_day + interval '1 month')::date-first_day-1) n
  ) select r.id,d.day,r.amount_sum,r.category,r.fixed from glow.expense_rules r join days d
    on d.day >= r.starts_on and (r.stopped_on is null or d.day < r.stopped_on)
  where (r.cadence='workday' and d.day = any(work_days))
     or (r.cadence='monthly' and extract(day from d.day) =
         least(extract(day from r.starts_on), extract(day from first_day + interval '1 month - 1 day')))
$$;

-- Запоминаем просмотренные даты отдельно для каждого правила. Смена недельного
-- графика не добавляет задним числом аренду за уже учтённый выходной.
create table if not exists glow.expense_posting_months (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  rule_id uuid not null,
  month date not null,
  through_day date not null,
  primary key(cabinet_id,rule_id,month),
  foreign key(cabinet_id,rule_id) references glow.expense_rules(cabinet_id,id)
);
alter table glow.expense_posting_months enable row level security;
drop policy if exists tenant on glow.expense_posting_months;
create policy tenant on glow.expense_posting_months to glow_app using(cabinet_id=glow.current_cabinet());
grant select,insert,update(through_day) on glow.expense_posting_months to glow_app;

create or replace function glow.post_expenses(first_day date, work_days date[], as_of date) returns void
language plpgsql as $$
declare cutoff date := least(as_of,glow.business_date(),(first_day+interval '1 month - 1 day')::date);
begin
  if cutoff < first_day or not exists(select from glow.expense_rules r where starts_on<=cutoff
    and (stopped_on is null or stopped_on>first_day) and not exists(select from glow.expense_posting_months m
      where m.rule_id=r.id and m.month=first_day and m.through_day>=cutoff)) then return; end if;
  perform glow.lock_cabinet();
  insert into glow.expenses(rule_id,recorded_on,amount_sum,category,fixed,cash_paid)
    select c.rule_id,c.day,c.amount,c.category,c.fixed,r.cash_paid from glow.expense_calendar(first_day,work_days) c
      join glow.expense_rules r on r.id=c.rule_id
      left join glow.expense_posting_months m on m.rule_id=r.id and m.month=first_day
    where c.day <= cutoff and (m.through_day is null or c.day>m.through_day)
    on conflict (cabinet_id,rule_id,recorded_on) do nothing;
  insert into glow.expense_posting_months(rule_id,month,through_day)
    select id,first_day,cutoff from glow.expense_rules where starts_on<=cutoff and (stopped_on is null or stopped_on>first_day)
    on conflict(cabinet_id,rule_id,month) do update set through_day=greatest(glow.expense_posting_months.through_day,excluded.through_day);
end $$;

create table if not exists glow.cash_checks (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  request_key uuid not null,
  checked_on date not null,
  opening_sum bigint not null check(opening_sum >= 0),
  expected_sum bigint not null,
  counted_sum bigint not null check(counted_sum >= 0),
  created_at timestamptz not null default now(),
  unique(cabinet_id,request_key)
);

create table if not exists glow.payment_dues (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  agreement_id uuid not null,
  due_on date not null,
  due_sum bigint not null check(due_sum between 1 and 1000000000),
  kind text not null check(kind in ('promise','installment')),
  unique(cabinet_id,client_id,id),
  unique(cabinet_id,agreement_id),
  foreign key(cabinet_id,client_id) references glow.clients(cabinet_id,id)
);
create unique index if not exists profit_agreement_client on glow.agreements(cabinet_id,client_id,id);
do $$ begin
  if not exists(select 1 from pg_constraint where conname='profit_due_agreement' and conrelid='glow.payment_dues'::regclass) then
    alter table glow.payment_dues add constraint profit_due_agreement foreign key(cabinet_id,client_id,agreement_id)
      references glow.agreements(cabinet_id,client_id,id);
  end if;
end $$;

create table if not exists glow.due_receipts (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  due_id uuid not null,
  payment_id uuid not null,
  amount_sum bigint not null check(amount_sum>0),
  primary key(cabinet_id,due_id,payment_id),
  foreign key(cabinet_id,client_id,due_id) references glow.payment_dues(cabinet_id,client_id,id),
  foreign key(cabinet_id,client_id,payment_id) references glow.payments(cabinet_id,client_id,id)
);

do $$ declare rel text;
begin
  foreach rel in array array['cash_checks','payment_dues','due_receipts'] loop
    execute format('alter table glow.%I enable row level security',rel);
    execute format('drop policy if exists tenant on glow.%I',rel);
    execute format('create policy tenant on glow.%I to glow_app using(cabinet_id=glow.current_cabinet())',rel);
    execute format('grant select,insert on glow.%I to glow_app',rel);
    execute format('create or replace trigger immutable before update or delete on glow.%I for each row execute function glow.reject_ledger_edit()',rel);
  end loop;
end $$;

create or replace view glow.profit_open_dues with(security_invoker=true) as
  select d.*,d.due_sum-coalesce((
    select sum(r.amount_sum) from glow.due_receipts r where r.due_id=d.id
      and not exists(select from glow.payments rev where rev.reversal_of=r.payment_id)
  ),0)::bigint as remaining
  from glow.payment_dues d;
grant select on glow.profit_open_dues to glow_app;

-- Обычное поступление гасит обещания по сроку. Платёж по рассрочке явно указывает свой взнос.
-- Отмена поступления снова открывает напоминание; суммы проводок остаются прежними.
create or replace function glow.profit_apply_receipt() returns trigger language plpgsql as $$
declare target text := nullif(current_setting('glow.profit_due',true),''); row_due record; left_sum bigint := new.amount_sum; take_sum bigint;
begin
  if new.reversal_of is not null then
    update glow.agreements a set resolved_on=null
      from glow.payment_dues d join glow.due_receipts r on r.due_id=d.id
      where a.id=d.agreement_id and r.payment_id=new.reversal_of;
    return new;
  end if;
  if new.kind <> 'receipt' or target='deposit' then return new; end if;
  for row_due in select * from glow.profit_open_dues d where d.client_id=new.client_id and d.remaining>0
      and ((target is null and d.kind='promise') or d.id::text=target)
      order by d.due_on,d.id loop
    take_sum := least(left_sum,row_due.remaining);
    insert into glow.due_receipts(client_id,due_id,payment_id,amount_sum) values(new.client_id,row_due.id,new.id,take_sum);
    if take_sum=row_due.remaining then update glow.agreements set resolved_on=new.recorded_on where id=row_due.agreement_id; end if;
    left_sum := left_sum-take_sum;
    exit when left_sum=0;
  end loop;
  return new;
end $$;
create or replace trigger profit_apply_receipt after insert on glow.payments for each row execute function glow.profit_apply_receipt();

create or replace function glow.promise_transfer(p_client uuid,p_amount bigint,p_due date,p_key uuid) returns uuid language plpgsql as $$
declare debt bigint; agreement uuid; old glow.payment_dues%rowtype;
begin
  perform glow.lock_cabinet();
  select * into old from glow.payment_dues where id=p_key;
  if found then
    if (old.client_id,old.due_sum,old.due_on,old.kind) is distinct from (p_client,p_amount,p_due,'promise'::text)
      then raise exception 'Эта форма уже сохранена. Откройте её заново.'; end if;
    return p_key;
  end if;
  select t.debt-(select coalesce(sum(remaining),0) from glow.profit_open_dues where client_id=p_client and kind='promise')
    into debt from glow.finance_totals('-infinity',glow.business_date(),p_client) t;
  if p_amount is null or p_amount not between 1 and least(debt,1000000000) then raise exception 'Обещанная сумма превышает свободный остаток долга.'; end if;
  if p_due is null or p_due<glow.business_date() then raise exception 'Выберите сегодняшний или будущий срок.'; end if;
  insert into glow.agreements(client_id,note,window_from,window_to) values
    (p_client,'Обещала перевести '||p_amount||' сум',p_due,p_due) returning id into agreement;
  insert into glow.payment_dues(id,client_id,agreement_id,due_on,due_sum,kind)
    values(p_key,p_client,agreement,p_due,p_amount,'promise');
  return p_key;
end $$;

create or replace function glow.collect_due(p_due uuid,p_key uuid,p_method text) returns uuid language plpgsql as $$
declare due glow.profit_open_dues%rowtype; payment uuid; amount bigint;
begin
  perform glow.lock_cabinet();
  select * into due from glow.profit_open_dues where id=p_due;
  if not found then raise exception 'Срок оплаты не найден.'; end if;
  select r.payment_id into payment from glow.due_receipts r join glow.payments p on p.id=r.payment_id
    where r.due_id=p_due and p.request_key=p_key;
  if found then return payment; end if;
  amount := due.remaining;
  if due.kind='promise' then
    select least(amount,t.debt) into amount from glow.finance_totals('-infinity',glow.business_date(),due.client_id) t;
  end if;
  if amount<=0 then raise exception 'К получению ничего не осталось.'; end if;
  perform set_config('glow.profit_due',p_due::text,true);
  payment := glow.record_payment(due.client_id,glow.business_date(),amount,p_method,'receipt',p_key,null,
    case when due.kind='promise' then 'Обещанный перевод' else 'Платёж по рассрочке' end);
  perform set_config('glow.profit_due','',true);
  return payment;
end $$;

create or replace function glow.cash_day(p_day date) returns table(incoming bigint, outgoing bigint, expenses bigint)
language sql stable as $$
  select coalesce(sum(amount_sum) filter(where kind='receipt'),0)::bigint,
    coalesce(sum(amount_sum) filter(where kind='refund'),0)::bigint,
    (select coalesce(sum(amount_sum),0)::bigint from glow.expenses where recorded_on=p_day and cash_paid)
  from glow.payments where recorded_on=p_day and method='cash'
$$;

commit;
