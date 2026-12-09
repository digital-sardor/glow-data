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

-- Обе формы сверки (в «Финансах» и в закрытии дня) хранят один снимок на ключ.
create or replace function glow.check_cash_replay() returns trigger language plpgsql as $$
declare previous glow.cash_checks%rowtype;
begin
  perform glow.lock_cabinet();
  select * into previous from glow.cash_checks where cabinet_id=new.cabinet_id and request_key=new.request_key;
  if found and (previous.checked_on,previous.opening_sum,previous.counted_sum)
    is distinct from (new.checked_on,new.opening_sum,new.counted_sum) then
    raise exception 'Эта сверка уже сохранена. Обновите форму и пересчитайте кассу.';
  end if;
  return new;
end $$;
create or replace trigger valid_cash_replay before insert on glow.cash_checks
  for each row execute function glow.check_cash_replay();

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

alter table glow.payment_dues add column if not exists plan_id uuid;
alter table glow.payment_dues add column if not exists position integer;
-- Only an upgrade from the old allocator needs this repair. The helper below
-- marks an installed allocator that already excludes visit and course receipts.
select set_config('glow.upgrade_promise_allocator',
  (to_regclass('glow.profit_open_dues') is not null
   and to_regprocedure('glow.is_course_deposit(uuid)') is null)::text, true);
-- n2-services.sql follows this migration on a new database.
create or replace function glow.is_course_deposit(payment uuid) returns boolean language plpgsql stable as $$
begin
  if to_regclass('glow.service_courses') is null then return false; end if;
  return exists(select from glow.service_courses c where c.payment_id=payment);
end $$;

create or replace view glow.profit_open_dues with(security_invoker=true) as
  select d.id,d.cabinet_id,d.client_id,d.agreement_id,d.due_on,d.due_sum,d.kind,
    least(d.due_sum,greatest(0,d.due_sum-coalesce((
      select sum(case p.kind when 'refund' then -r.amount_sum else r.amount_sum end)
      from glow.due_receipts r join glow.payments p on p.id=r.payment_id
      where r.due_id=d.id and not exists(select from glow.payments rev where rev.reversal_of=r.payment_id)
        and (d.kind<>'promise' or p.kind='refund' or (p.visit_id is null and
          not glow.is_course_deposit(p.id)))
    ),0)))::bigint as remaining,d.plan_id,d.position
  from glow.payment_dues d;
grant select on glow.profit_open_dues to glow_app;

-- Restore reminders closed by historical visit payments or course prepayments.
update glow.agreements a set resolved_on=null
  from glow.profit_open_dues d where current_setting('glow.upgrade_promise_allocator')::boolean
    and d.agreement_id=a.id and d.kind='promise' and d.remaining>0
    and a.resolved_on is not null
    and exists (select from glow.due_receipts r join glow.payments p on p.id=r.payment_id
      where r.due_id=d.id and p.kind='receipt' and (p.visit_id is not null or glow.is_course_deposit(p.id)));

create or replace function glow.profit_apply_receipt() returns trigger language plpgsql as $$
declare
  target text := nullif(current_setting('glow.profit_due',true),'');
  row_due record;
  left_sum bigint := new.amount_sum;
  take_sum bigint;
  visit_plan uuid;
  debt_amount bigint;
  advance_amount bigint;
  debt_payment bigint;
begin
  if new.reversal_of is not null then
    update glow.agreements a set resolved_on=case when d.remaining=0 then new.recorded_on else null end
      from glow.profit_open_dues d join glow.due_receipts r on r.due_id=d.id
      where a.id=d.agreement_id and r.payment_id=new.reversal_of
        and not exists(select from glow.plans p where p.id=d.plan_id and p.status='stopped');
    return new;
  end if;
  if target='deposit' then return new; end if;
  if new.visit_id is not null then
    select st.plan_id into visit_plan from glow.visits v join glow.appointments a on a.id=v.appointment_id
      join glow.plan_steps st on st.id=a.plan_step_id where v.id=new.visit_id;
  end if;
  if new.visit_id is null or new.kind='refund' then
    select debt,advance into debt_amount,advance_amount
      from glow.finance_totals('-infinity',new.recorded_on,new.client_id);
  end if;

  if new.kind='refund' then
    -- A real refund reopens previously paid promises only for the amount that adds to debt.
    left_sum := least(new.amount_sum,debt_amount);
    for row_due in select * from glow.profit_open_dues
        where client_id=new.client_id and kind='promise' and remaining<due_sum
        order by due_on desc,id loop
      exit when left_sum=0;
      take_sum := least(left_sum,row_due.due_sum-row_due.remaining);
      insert into glow.due_receipts(client_id,due_id,payment_id,amount_sum)
        values(new.client_id,row_due.id,new.id,take_sum);
      update glow.agreements set resolved_on=null where id=row_due.agreement_id;
      left_sum := left_sum-take_sum;
    end loop;
    return new;
  end if;

  debt_payment := greatest(0,debt_amount-advance_amount+new.amount_sum);
  for row_due in select * from glow.profit_open_dues d where d.client_id=new.client_id and d.remaining>0
      and ((target is null and ((new.visit_id is null and d.kind='promise') or d.plan_id=visit_plan)) or d.id::text=target)
      order by d.due_on,d.id loop
    if row_due.kind='promise' then
      if new.visit_id is not null then continue; end if;
      left_sum := least(left_sum,debt_payment);
    end if;
    exit when left_sum=0;
    take_sum := least(left_sum,row_due.remaining);
    insert into glow.due_receipts(client_id,due_id,payment_id,amount_sum) values(new.client_id,row_due.id,new.id,take_sum);
    if take_sum=row_due.remaining then update glow.agreements set resolved_on=new.recorded_on where id=row_due.agreement_id; end if;
    left_sum := left_sum-take_sum;
    debt_payment := debt_payment-take_sum;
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
    where r.due_id=p_due and p.request_key=p_key and p.kind='receipt';
  if found then return payment; end if;
  if exists(select from glow.payments where request_key=p_key) then raise exception 'Эта форма оплаты уже использована.'; end if;
  if due.kind='installment' and exists(select from glow.plans where id=due.plan_id and status='stopped') then
    raise exception 'Курс остановлен. Проверьте окончательный расчёт с клиенткой.'; end if;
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
  select coalesce(sum(net_amount) filter(where original_kind='receipt'),0)::bigint,
    coalesce(sum(net_amount) filter(where original_kind='refund'),0)::bigint,
    (select coalesce(sum(amount_sum),0)::bigint from glow.expenses where recorded_on=p_day and cash_paid)
  from (
    select case when reversal_of is null then kind when kind='receipt' then 'refund' else 'receipt' end as original_kind,
      case when reversal_of is null then amount_sum else -amount_sum end as net_amount
    from glow.payments where recorded_on=p_day and method='cash'
  ) as cash_entries
$$;

create table if not exists glow.installment_schedules (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  plan_id uuid not null,
  starts_on date not null,
  periods integer not null check(periods between 2 and 24),
  interval_days integer not null check(interval_days between 1 and 365),
  total_sum bigint not null check(total_sum>0),
  unique(cabinet_id,plan_id),
  foreign key(cabinet_id,client_id,plan_id) references glow.plans(cabinet_id,client_id,id)
);
create unique index if not exists installment_position on glow.payment_dues(cabinet_id,plan_id,position);
do $$ begin
  if not exists(select from pg_constraint where conname='profit_installment_plan' and conrelid='glow.payment_dues'::regclass) then
    alter table glow.payment_dues add constraint profit_installment_plan foreign key(cabinet_id,client_id,plan_id)
      references glow.plans(cabinet_id,client_id,id);
  end if;
end $$;

-- Связанные с курсом платежи (первоначальный аванс и оплата на визитах) уже уменьшают сумму рассрочки.
create or replace function glow.course_to_finance(p_plan uuid) returns bigint language plpgsql stable as $$
declare answer bigint;
begin
  select greatest(0,coalesce((select sum(estimate_sum) from glow.plan_steps where plan_id=p_plan and status<>'declined'),0)-
    coalesce((select sum(case p.kind when 'receipt' then p.amount_sum else -p.amount_sum end) from glow.payments p
      where p.id=sc.payment_id or p.reversal_of=sc.payment_id or exists(
        select from glow.visits v join glow.appointments a on a.id=v.appointment_id
          join glow.plan_steps step on step.id=a.plan_step_id where v.id=p.visit_id and step.plan_id=p_plan)),0))
    into answer from glow.plans pl left join glow.service_courses sc on sc.plan_id=pl.id
    where pl.id=p_plan and pl.status='active'
      and (sc.plan_id is not null or (select count(*) from glow.plan_steps where plan_id=p_plan and status<>'declined')>=2)
      and not exists(select from glow.plan_steps where plan_id=p_plan and status<>'declined' and estimate_sum is null);
  return answer;
end $$;

create or replace function glow.plan_installments(p_plan uuid,p_first date,p_count int,p_interval int,p_key uuid)
returns uuid language plpgsql as $$
declare client uuid; total bigint; each_sum bigint; part bigint; day date; agreement uuid; old glow.installment_schedules%rowtype;
begin
  perform glow.lock_cabinet();
  select * into old from glow.installment_schedules where plan_id=p_plan;
  if found then
    if old.id=p_key and (old.starts_on,old.periods,old.interval_days)=(p_first,p_count,p_interval) then return old.id; end if;
    raise exception 'По курсу уже есть график платежей.';
  end if;
  select client_id into client from glow.plans where id=p_plan;
  total := glow.course_to_finance(p_plan);
  if total is null or total<=0 then raise exception 'Нет активного курса с остатком к оплате.'; end if;
  if p_count not between 2 and 24 or p_interval not between 1 and 365 or p_first<glow.business_date()
    or total<p_count then raise exception 'Проверьте сроки и число взносов.'; end if;
  each_sum := total/p_count;
  insert into glow.installment_schedules(id,client_id,plan_id,starts_on,periods,interval_days,total_sum)
    values(p_key,client,p_plan,p_first,p_count,p_interval,total);
  for i in 1..p_count loop
    part := case when i=p_count then total-each_sum*(p_count-1) else each_sum end;
    if part>1000000000 then raise exception 'Разделите оплату на большее число взносов.'; end if;
    day := p_first+(i-1)*p_interval;
    insert into glow.agreements(client_id,note,window_from,window_to) values(client,
      'Взнос по курсу '||i||' из '||p_count||' — '||part||' сум',day,day) returning id into agreement;
    insert into glow.payment_dues(client_id,agreement_id,due_on,due_sum,kind,plan_id,position)
      values(client,agreement,day,part,'installment',p_plan,i);
  end loop;
  return p_key;
end $$;

create or replace function glow.stop_installment_reminders() returns trigger language plpgsql as $$
begin
  if new.status='stopped' and old.status is distinct from new.status then
    update glow.agreements a set resolved_on=glow.business_date() from glow.payment_dues d
      where d.plan_id=new.id and a.id=d.agreement_id and a.resolved_on is null;
  end if;
  return new;
end $$;
create or replace trigger stop_installment_reminders after update of status on glow.plans
  for each row execute function glow.stop_installment_reminders();

create table if not exists glow.booking_deposits (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  appointment_id uuid not null,
  payment_id uuid not null,
  primary key(cabinet_id,payment_id),
  foreign key(cabinet_id,client_id,appointment_id) references glow.appointments(cabinet_id,client_id,id),
  foreign key(cabinet_id,client_id,payment_id) references glow.payments(cabinet_id,client_id,id)
);
create index if not exists deposits_by_booking on glow.booking_deposits(cabinet_id,appointment_id);

create or replace function glow.take_booking_deposit(p_booking uuid,p_amount bigint,p_method text,p_key uuid) returns uuid
language plpgsql as $$
declare client uuid; result uuid; old glow.payments%rowtype;
begin
  perform glow.lock_cabinet();
  select p.* into old from glow.booking_deposits b join glow.payments p on p.id=b.payment_id
    where b.appointment_id=p_booking and p.request_key=p_key;
  if found then
    if old.amount_sum<>p_amount or old.method<>p_method then raise exception 'Эта бронь уже оплачена. Обновите страницу.'; end if;
    return old.id;
  end if;
  select a.client_id into client from glow.appointments a where id=p_booking and a.status='booked'
    and not exists(select from glow.visits where appointment_id=p_booking);
  if not found then raise exception 'Бронь доступна только для открытой записи.'; end if;
  if exists(select from glow.booking_deposits b where appointment_id=p_booking
      and not exists(select from glow.payments where reversal_of=b.payment_id)) then raise exception 'Предоплата за бронь уже внесена.'; end if;
  if p_amount not between 1 and 1000000000 then raise exception 'Проверьте сумму предоплаты.'; end if;
  perform set_config('glow.profit_due','deposit',true);
  result := glow.record_payment(client,glow.business_date(),p_amount,p_method,'receipt',p_key,null,'Предоплата за бронь');
  perform set_config('glow.profit_due','',true);
  insert into glow.booking_deposits(client_id,appointment_id,payment_id) values(client,p_booking,result);
  return result;
end $$;
create table if not exists glow.usd_purchases(
  id uuid primary key,
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  batch_id uuid not null,
  movement_id uuid not null,
  purchased_on date not null,
  usd_cents bigint not null check(usd_cents>0),
  exchange_rate numeric(16,4) not null check(exchange_rate>0),
  quantity_milli bigint not null check(quantity_milli>0),
  total_sum bigint not null check(total_sum=round(usd_cents*exchange_rate/100) and total_sum between 1 and 1000000000),
  unique(cabinet_id,movement_id),
  foreign key(cabinet_id,batch_id,movement_id) references glow.stock_movements(cabinet_id,batch_id,id)
);

do $$ declare rel text;
begin
  foreach rel in array array['usd_purchases','installment_schedules','booking_deposits'] loop
    execute format('alter table glow.%I enable row level security',rel);
    execute format('drop policy if exists tenant on glow.%I',rel);
    execute format('create policy tenant on glow.%I to glow_app using(cabinet_id=glow.current_cabinet())',rel);
    execute format('grant select,insert on glow.%I to glow_app',rel);
    execute format('create or replace trigger immutable before update or delete on glow.%I for each row execute function glow.reject_ledger_edit()',rel);
  end loop;
end $$;

create or replace function glow.buy_in_usd(p_name text,p_unit text,p_series text,p_expiry date,p_day date,p_milli bigint,
  p_cents bigint,p_rate numeric,p_key uuid) returns uuid language plpgsql as $$
declare lot uuid; product uuid; move uuid; total bigint; unit_cost bigint; old record; base_unit text;
begin
  perform glow.lock_cabinet();
  select u.*,b.series,b.expires_on,p.name,p.unit into old from glow.usd_purchases u
    join glow.batches b on b.id=u.batch_id join glow.products p on p.id=b.product_id where u.id=p_key;
  if found then
    if (old.purchased_on,old.usd_cents,old.exchange_rate,old.quantity_milli,old.series,old.expires_on,lower(old.name),lower(old.unit))
      is distinct from (p_day,p_cents,p_rate,p_milli,p_series,p_expiry,lower(p_name),lower(p_unit))
      then raise exception 'Эта закупка уже сохранена. Откройте форму заново.'; end if;
    return old.movement_id;
  end if;
  if p_rate<=0 or p_rate<>round(p_rate,4) or p_cents<=0 or p_milli not between 1 and 100000000
    or p_day>glow.business_date() or p_expiry<p_day then raise exception 'Проверьте даты, сумму счёта, количество и курс.'; end if;
  if round(p_cents*p_rate/100) not between 1 and 1000000000 then raise exception 'Стоимость закупки должна быть от 1 до 1 000 000 000 сум.'; end if;
  total := round(p_cents*p_rate/100);
  unit_cost := round(total*1000.0/p_milli);
  select id,unit into product,base_unit from glow.products where lower(btrim(name))=lower(btrim(p_name)) order by id limit 1;
  if product is null then
    insert into glow.products(name,unit) values(trim(p_name),trim(p_unit)) returning id into product;
  elsif lower(trim(base_unit))<>lower(trim(p_unit)) then raise exception 'Проверьте единицу измерения препарата.'; end if;
  select id,expires_on,unit_cost_sum into old from glow.batches where product_id=product and series=p_series;
  if found then
    if old.expires_on<>p_expiry or old.unit_cost_sum<>unit_cost then raise exception 'У этой серии уже указаны другие срок или цена.'; end if;
    lot := old.id;
  else
    insert into glow.batches(product_id,series,expires_on,unit_cost_sum) values(product,p_series,p_expiry,unit_cost) returning id into lot;
  end if;
  move := glow.stock2_receive_valued(lot,p_day,p_milli,total,p_key,'Закупка в долларах');
  insert into glow.usd_purchases(id,batch_id,movement_id,purchased_on,usd_cents,exchange_rate,quantity_milli,total_sum)
    values(p_key,lot,move,p_day,p_cents,p_rate,p_milli,total);
  return move;
end $$;

commit;
