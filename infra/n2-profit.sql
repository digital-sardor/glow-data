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
      and category = new.category and recorded_on <= new.recorded_on and new.rule_id is null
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
    insert into glow.expenses(recorded_on,category,amount_sum,fixed,reversal_of)
      select day,category,-amount_sum,fixed,id from glow.expenses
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

create or replace function glow.post_expenses(first_day date, work_days date[], as_of date) returns void
language sql as $$
  insert into glow.expenses(rule_id,recorded_on,amount_sum,category,fixed)
    select rule_id,day,amount,category,fixed from glow.expense_calendar(first_day,work_days)
    where day <= least(as_of,glow.business_date())
    on conflict (cabinet_id,rule_id,recorded_on) do nothing
$$;
commit;
