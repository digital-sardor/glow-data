begin;

create table if not exists glow.retention_preferences (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  snoozed_until date,
  do_not_contact boolean not null default false,
  primary key (cabinet_id, client_id),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id)
);

create table if not exists glow.retention_templates (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  key text not null check (key ~ '^[a-z][a-z0-9_-]{0,47}$'),
  body text not null check (length(btrim(body)) between 1 and 1000),
  primary key (cabinet_id, key)
);

create table if not exists glow.retention_touches (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  template_key text not null check (template_key ~ '^[a-z][a-z0-9_-]{0,47}$'),
  channel text not null check (channel in ('whatsapp', 'telegram')),
  sent_at timestamptz not null default now(),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id),
  unique (cabinet_id, client_id, id)
);
create index if not exists retention_touches_client on glow.retention_touches (cabinet_id, client_id, sent_at desc);

do $$
declare relation text;
begin
  foreach relation in array array['retention_preferences', 'retention_templates', 'retention_touches'] loop
    execute format('alter table glow.%I enable row level security', relation);
    if not exists (select from pg_policies where schemaname = 'glow' and tablename = relation and policyname = 'cabinet_access') then
      execute format('create policy cabinet_access on glow.%I to glow_app using (cabinet_id = glow.current_cabinet())', relation);
    end if;
    execute format('grant select, insert on glow.%I to glow_app', relation);
  end loop;
end $$;
grant update (snoozed_until, do_not_contact) on glow.retention_preferences to glow_app;
grant update (body) on glow.retention_templates to glow_app;

-- Retention runs before Services in a fresh migration. Resolve the optional passport table at read time.
create or replace function glow.retention_passport_rules()
returns table (service_id uuid, repeat_from_days int, repeat_to_days int, control_days int)
language plpgsql stable set search_path = pg_catalog, glow as $$
begin
  if to_regclass('glow.service_passports') is not null then
    return query select p.service_id, p.repeat_from_days, p.repeat_to_days, p.control_days from glow.service_passports p;
  end if;
end
$$;
revoke all on function glow.retention_passport_rules() from public;
grant execute on function glow.retention_passport_rules() to glow_app;

-- SQL вызывается с ролью приложения. Контекст кабинета применяется общими политиками RLS.
create or replace function glow.retention_due(p_date date, p_client uuid default null)
returns table (
  client_id uuid, name text, phone text, channel text, kind text, due date,
  service_name text, visit_id uuid, amount bigint, amount_label text,
  detail text, last_sent timestamptz
)
language sql stable set search_path = pg_catalog, glow as $$
  with clients as materialized (
    select c.* from glow.clients c left join glow.retention_preferences p on p.client_id = c.id
    where (p_client is null or c.id = p_client)
      and not coalesce(p.do_not_contact, false)
      and (p.snoozed_until is null or p.snoozed_until <= p_date)
  ), visit_totals as (
    select v.id, v.client_id, v.visited_on, coalesce(sum(ch.amount_sum), 0)::bigint as amount,
      count(ch.id) > 0 as has_charge
    from glow.visits v join clients c on c.id = v.client_id
    left join glow.charges ch on ch.visit_id = v.id and ch.recorded_on <= p_date
    where v.visited_on <= p_date group by v.id
  ), last_visit as (
    select distinct on (v.client_id) v.client_id, v.id, v.visited_on, s.id as service_id, s.name as service_name, s.price_sum
    from visit_totals v
    left join lateral (
      select s.id, s.name, s.price_sum from glow.charges ch join glow.services s on s.id = ch.service_id
      where ch.visit_id = v.id and ch.reversal_of is null and ch.amount_sum >= 0 and ch.recorded_on <= p_date
      order by ch.amount_sum desc, ch.id limit 1
    ) s on true
    order by v.client_id, v.visited_on desc, v.id
  ), average_visit as (
    select client_id, round(avg(amount) filter (where has_charge))::bigint as amount
    from visit_totals group by client_id
  ), booked as (
    select distinct a.client_id from glow.appointments a join clients c on c.id = a.client_id
    where a.scheduled_on >= p_date and a.status not in ('cancelled', 'no_show')
  ), accounts as (
    -- Тип обратной записи платежа противоположен исходному (glow.record_payment и glow.finance_totals).
    select x.client_id, sum(x.delta)::bigint as balance from (
      select p.client_id, case when p.kind = 'receipt' then p.amount_sum else -p.amount_sum end as delta
        from glow.payments p join clients c on c.id = p.client_id where p.recorded_on <= p_date
      union all
      select ch.client_id, -ch.amount_sum from glow.charges ch join clients c on c.id = ch.client_id
        where ch.recorded_on <= p_date
    ) x group by x.client_id
  ), last_sent as (
    select t.client_id, max(t.sent_at) as sent_at from glow.retention_touches t
    join clients c on c.id = t.client_id
    where (t.sent_at at time zone 'Asia/Tashkent')::date <= p_date group by t.client_id
  ), birthdays as (
    select c.id, min(make_date(y.year, extract(month from c.birthday)::int, 1)
      + (extract(day from c.birthday)::int - 1)) as due
    from clients c cross join lateral generate_series(extract(year from p_date)::int, extract(year from p_date)::int + 1) y(year)
    where c.birthday is not null
      and make_date(y.year, extract(month from c.birthday)::int, 1) + (extract(day from c.birthday)::int - 1)
        between p_date and p_date + 14
    group by c.id
  ), latest_cancel as (
    select distinct on (a.client_id) a.client_id, a.scheduled_on, s.name, s.price_sum
    from glow.appointments a join clients c on c.id = a.client_id
    left join last_visit v on v.client_id = a.client_id
    left join glow.services s on s.id = a.service_id
    where a.status = 'cancelled' and a.scheduled_on between p_date - 30 and p_date + 30
      and (v.id is null or v.visited_on < a.scheduled_on)
    order by a.client_id, a.scheduled_on desc, a.scheduled_at desc, a.id
  ), reasons(client_id, rank, kind, due, service_name, visit_id, amount, amount_label, detail, link_id) as (
    select p.client_id, 1, 'course', st.window_to, s.name, null::uuid,
      coalesce(st.estimate_sum, s.price_sum), 'следующая процедура', p.name, st.id
    from glow.plans p join clients c on c.id = p.client_id
    join lateral (
      select st.* from glow.plan_steps st where st.plan_id = p.id
        and st.status in ('agreed', 'booked', 'postponed') order by st.position limit 1
    ) st on true
    join glow.services s on s.id = st.service_id
    where p.status = 'active' and st.window_to < p_date
      and exists (select from glow.plan_steps done where done.plan_id = p.id and done.status = 'done')
    union all
    select a.client_id, case when a.note ~* 'контрол' then 3 else 2 end,
      case when a.note ~* 'контрол' then 'control' else 'repeat' end,
      a.window_from, v.service_name, a.visit_id, v.price_sum, 'по прайсу', a.note, a.id
    from glow.agreements a join clients c on c.id = a.client_id
    left join last_visit v on v.client_id = a.client_id
    where (a.resolved_on is null or a.resolved_on > p_date) and a.created_on <= p_date
      and a.window_from <= p_date + 7
      and (a.visit_id is null or a.visit_id = v.id)
    union all
    select v.client_id, reason.rank, reason.kind, v.visited_on + reason.days, v.service_name, v.id,
      case when reason.kind = 'repeat' then v.price_sum end,
      case when reason.kind = 'repeat' then 'по прайсу' end,
      v.service_name, v.id
    from last_visit v join glow.retention_passport_rules() p on p.service_id = v.service_id
    cross join lateral (values (2, 'repeat', p.repeat_from_days), (3, 'control', p.control_days)) reason(rank, kind, days)
    where v.visited_on + reason.days <= p_date
      and not exists (
        select from glow.agreements a where a.visit_id = v.id and a.resolved_on <= p_date
          and ((reason.kind = 'control') = (a.note ~* 'контрол'))
      )
    union all
    select a.client_id, 4, 'cancelled', a.scheduled_on, a.name, null, a.price_sum, 'по прайсу', '', null
    from latest_cancel a
    union all
    select v.client_id, 5, 'long', v.visited_on, v.service_name, v.id, a.amount, 'средний чек', '', v.id
    from last_visit v join average_visit a on a.client_id = v.client_id
    where v.visited_on <= p_date - 120
    union all
    select b.id, 6, 'birthday', b.due, null, null, null, null, '', null
    from birthdays b
    union all
    select a.client_id, 7, 'debt', p_date, null, null, -a.balance, 'долг', '', null
    from accounts a where a.balance < 0
  ), ranked as (
    select distinct on (r.client_id, r.rank) r.*
    from reasons r left join booked b on b.client_id = r.client_id
    where b.client_id is null or r.rank >= 6
    order by r.client_id, r.rank, r.due, r.link_id
  )
  select c.id, c.name, c.phone, c.contact_channel, r.kind, r.due, r.service_name, r.visit_id,
    r.amount, r.amount_label, r.detail, t.sent_at
  from ranked r join clients c on c.id = r.client_id left join last_sent t on t.client_id = r.client_id
  order by r.rank, r.due, c.name, c.id
$$;

revoke all on function glow.retention_due(date, uuid) from public;
grant execute on function glow.retention_due(date, uuid) to glow_app;

commit;
