-- Напоминание относится к конкретному времени записи. После переноса оно понадобится снова.
create table if not exists glow.dayplan_reminders (
  cabinet_id uuid not null default glow.current_cabinet(),
  client_id uuid not null,
  appointment_id uuid not null,
  scheduled_on date not null,
  scheduled_at time(0) not null,
  primary key (cabinet_id, appointment_id, scheduled_on, scheduled_at),
  foreign key (cabinet_id, client_id, appointment_id) references glow.appointments(cabinet_id, client_id, id)
);
alter table glow.dayplan_reminders enable row level security;
do $$ begin
  if not exists (select from pg_policies where schemaname='glow' and tablename='dayplan_reminders' and policyname='cabinet_access') then
    create policy cabinet_access on glow.dayplan_reminders to glow_app using (cabinet_id=glow.current_cabinet());
  end if;
end $$;
grant select, insert on glow.dayplan_reminders to glow_app;

-- У старых платежей известна дата, но не время поступления. Для показателя предоплаты
-- берём только аванс, уже доступный на начало дня, и распределяем по порядку приёмов.
create or replace function glow.dayplan_visit_stats(p_from date,p_to date)
returns table(visits int, clients int, returners int, prepaid int, priced int, average_check bigint)
language sql stable security invoker as $$
  with period as (
    select v.id,v.client_id,v.visited_on,v.created_at,a.scheduled_at
    from glow.visits v left join glow.appointments a on a.id=v.appointment_id
    where v.visited_on between p_from and p_to
  ), people as (
    select distinct client_id from period
  ), entries as (
    select p.client_id,p.recorded_on,case when p.kind='receipt' then p.amount_sum else -p.amount_sum end as net
    from glow.payments p join people using(client_id) where p.recorded_on<=p_to
    union all
    select c.client_id,c.recorded_on,-c.amount_sum from glow.charges c join people using(client_id) where c.recorded_on<=p_to
    union all
    select client_id,visited_on,0 from period
  ), balances as (
    select client_id,recorded_on,coalesce(sum(sum(net)) over(partition by client_id order by recorded_on
      rows between unbounded preceding and 1 preceding),0) as opening
    from entries group by client_id,recorded_on
  ), charges as (
    select c.visit_id,sum(c.amount_sum) as check_sum,
      sum(c.amount_sum) filter(where c.recorded_on=v.visited_on) as on_day
    from glow.charges c join period v on v.id=c.visit_id where c.recorded_on<=p_to group by c.visit_id
  ), receipts as (
    select p.visit_id,sum(case when p.kind='receipt' then p.amount_sum else -p.amount_sum end) as paid
    from glow.payments p join period v on v.id=p.visit_id and v.visited_on=p.recorded_on group by p.visit_id
  ), bills as (
    select v.*,b.opening,c.check_sum,greatest(0,coalesce(c.on_day,0)-coalesce(r.paid,0)) as uncovered
    from period v join balances b on b.client_id=v.client_id and b.recorded_on=v.visited_on
    left join charges c on c.visit_id=v.id left join receipts r on r.visit_id=v.id
  ), ordered as (
    select bills.*,opening-coalesce(sum(uncovered) over(partition by client_id,visited_on
      order by scheduled_at nulls last,created_at,id rows between unbounded preceding and 1 preceding),0) as available
    from bills
  )
  select count(*)::int,(select count(*)::int from people),
    (select count(*)::int from people p where exists(select from glow.visits v where v.client_id=p.client_id and v.visited_on<p_from)),
    count(*) filter(where check_sum>0 and uncovered>0 and available>0)::int,
    count(*) filter(where check_sum>0)::int,round(avg(check_sum))::bigint
  from ordered
$$;
revoke all on function glow.dayplan_visit_stats(date,date) from public;
grant execute on function glow.dayplan_visit_stats(date,date) to glow_app;

create table if not exists glow.dayplan_reads (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  event_key text not null check (length(event_key) between 1 and 200),
  primary key (cabinet_id, event_key)
);
alter table glow.dayplan_reads enable row level security;
do $$ begin
  if not exists (select from pg_policies where schemaname='glow' and tablename='dayplan_reads' and policyname='cabinet_access') then
    create policy cabinet_access on glow.dayplan_reads to glow_app using (cabinet_id=glow.current_cabinet());
  end if;
end $$;
grant select,insert on glow.dayplan_reads to glow_app;
