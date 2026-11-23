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
    where a.scheduled_on >= p_date and a.status = 'booked'
      and not exists (select from glow.visits v where v.appointment_id = a.id and v.visited_on <= p_date)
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
      and not exists (select from glow.payment_dues d where d.agreement_id = a.id)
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

begin;

create table if not exists glow.retention_care_settings (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  service_id uuid not null,
  day_two boolean not null default true,
  day_fourteen boolean not null default true,
  before_repeat boolean not null default true,
  primary key (cabinet_id, service_id),
  foreign key (cabinet_id, service_id) references glow.services (cabinet_id, id)
);

create table if not exists glow.retention_campaigns (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  service_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 120),
  months integer not null check (months between 1 and 24),
  created_on date not null default glow.business_date(),
  closed_on date,
  foreign key (cabinet_id, service_id) references glow.services (cabinet_id, id),
  unique (cabinet_id, id)
);

create table if not exists glow.retention_campaign_members (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  campaign_id uuid not null,
  client_id uuid not null,
  last_visit_on date not null,
  primary key (cabinet_id, campaign_id, client_id),
  foreign key (cabinet_id, campaign_id) references glow.retention_campaigns (cabinet_id, id),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id)
);

alter table glow.retention_touches
  add column if not exists source_visit_id uuid,
  add column if not exists campaign_id uuid,
  add column if not exists answered_at timestamptz;

do $$
begin
  if not exists (select from pg_constraint where conrelid = 'glow.retention_touches'::regclass and conname = 'retention_touch_origin') then
    alter table glow.retention_touches
      add constraint retention_touch_origin check (
        ((template_key in ('care_day_two', 'care_day_fourteen', 'care_repeat')) = (source_visit_id is not null))
        and ((template_key = 'campaign') = (campaign_id is not null))
      ),
      add constraint retention_touch_origin_visit foreign key (cabinet_id, client_id, source_visit_id)
        references glow.visits (cabinet_id, client_id, id),
      add constraint retention_touch_origin_campaign foreign key (cabinet_id, campaign_id, client_id)
        references glow.retention_campaign_members (cabinet_id, campaign_id, client_id);
  end if;
end $$;

create unique index if not exists retention_care_once
  on glow.retention_touches (cabinet_id, source_visit_id, template_key) where source_visit_id is not null;
create unique index if not exists retention_campaign_once
  on glow.retention_touches (cabinet_id, campaign_id, client_id) where campaign_id is not null;

create table if not exists glow.retention_outcomes (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  touch_id uuid not null,
  appointment_id uuid not null,
  primary key (cabinet_id, touch_id),
  unique (cabinet_id, appointment_id),
  foreign key (cabinet_id, client_id, touch_id) references glow.retention_touches (cabinet_id, client_id, id),
  foreign key (cabinet_id, client_id, appointment_id) references glow.appointments (cabinet_id, client_id, id)
);

create table if not exists glow.retention_referrals (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  referrer_id uuid not null,
  primary key (cabinet_id, client_id),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id),
  foreign key (cabinet_id, referrer_id) references glow.clients (cabinet_id, id),
  check (client_id <> referrer_id)
);

create index if not exists retention_referrals_parent on glow.retention_referrals (cabinet_id, referrer_id);

do $$
declare relation text;
begin
  foreach relation in array array['retention_care_settings', 'retention_campaigns', 'retention_campaign_members', 'retention_outcomes', 'retention_referrals'] loop
    execute format('alter table glow.%I enable row level security', relation);
    if not exists (select from pg_policies where schemaname = 'glow' and tablename = relation and policyname = 'cabinet_access') then
      execute format('create policy cabinet_access on glow.%I to glow_app using (cabinet_id = glow.current_cabinet())', relation);
    end if;
    execute format('grant select, insert on glow.%I to glow_app', relation);
  end loop;
end $$;

grant update (answered_at) on glow.retention_touches to glow_app;
grant update (day_two, day_fourteen, before_repeat) on glow.retention_care_settings to glow_app;
grant update (closed_on) on glow.retention_campaigns to glow_app;
grant update (referrer_id), delete on glow.retention_referrals to glow_app;
grant delete on glow.retention_outcomes to glow_app;

-- В расчёт попадают только записи, созданные после касания, и визиты по этим записям.
create or replace function glow.retention_touch_results(p_date date)
returns table (touch_id uuid, client_id uuid, campaign_id uuid, appointment_id uuid, visit_id uuid, answered boolean, revenue bigint)
language sql stable set search_path = pg_catalog, glow as $$
  select t.id, t.client_id, t.campaign_id, a.id, v.id, t.answered_at is not null, coalesce(ch.amount, 0)::bigint
  from glow.retention_touches t
  left join glow.retention_outcomes o on o.touch_id = t.id
  left join glow.appointments a on a.id = o.appointment_id
    and a.created_at >= t.sent_at and a.status = 'booked'
  left join glow.visits v on v.appointment_id = a.id and v.visited_on <= p_date
  left join lateral (select sum(c.amount_sum) as amount from glow.charges c where c.visit_id = v.id and c.recorded_on <= p_date) ch on v.id is not null
  where (t.sent_at at time zone 'Asia/Tashkent')::date <= p_date
$$;

create or replace function glow.retention_care_due(p_date date)
returns table (client_id uuid, name text, phone text, channel text, service_name text, visit_id uuid, kind text, due date)
language sql stable set search_path = pg_catalog, glow as $$
  with last_service_visit as (
    select distinct on (v.client_id, s.id) v.client_id, v.id, v.visited_on, s.id as service_id, s.name
    from glow.visits v
    join glow.charges ch on ch.visit_id = v.id and ch.reversal_of is null and ch.amount_sum >= 0 and ch.recorded_on <= p_date
    join glow.services s on s.id = ch.service_id
    join glow.retention_care_settings cs on cs.service_id = s.id
    where v.visited_on <= p_date
    order by v.client_id, s.id, v.visited_on desc, v.id
  )
  select c.id, c.name, c.phone, c.contact_channel, v.name, v.id, step.kind, v.visited_on + step.first_day
  from last_service_visit v
  join glow.clients c on c.id = v.client_id
  join glow.retention_care_settings cs on cs.service_id = v.service_id
  left join glow.retention_passport_rules() sp on sp.service_id = v.service_id
  left join glow.retention_preferences p on p.client_id = v.client_id
  cross join lateral (values
    ('care_day_two', cs.day_two, 2, 6),
    ('care_day_fourteen', cs.day_fourteen, 14, 20),
    ('care_repeat', cs.before_repeat, greatest(1, sp.repeat_from_days - 3), sp.repeat_from_days - 1)
  ) step(kind, enabled, first_day, last_day)
  where step.enabled and p_date - v.visited_on between step.first_day and step.last_day
    and not coalesce(p.do_not_contact, false) and (p.snoozed_until is null or p.snoozed_until <= p_date)
    and not exists (select from glow.retention_touches t where t.source_visit_id = v.id and t.template_key = step.kind)
    and (step.kind <> 'care_repeat' or not exists (
      select from glow.appointments a where a.client_id = v.client_id and a.scheduled_on >= p_date and a.status = 'booked'
    ))
  order by v.visited_on + step.first_day, c.name, step.kind
$$;

create or replace function glow.retention_campaign_candidates(p_service uuid, p_months int, p_date date)
returns table (client_id uuid, last_visit_on date)
language sql stable set search_path = pg_catalog, glow as $$
  with eligible as (
    select v.client_id, max(v.visited_on) as last_visit_on
    from glow.visits v
    where v.visited_on <= p_date
    group by v.client_id
    having max(v.visited_on) <= (p_date - make_interval(months => p_months))::date
  )
  select e.client_id, e.last_visit_on from eligible e
  left join glow.retention_preferences p on p.client_id = e.client_id
  where p_months between 1 and 24
    and not coalesce(p.do_not_contact, false) and (p.snoozed_until is null or p.snoozed_until <= p_date)
    and exists (
      select from glow.charges ch join glow.visits v on v.id = ch.visit_id
      where ch.service_id = p_service and ch.client_id = e.client_id and ch.reversal_of is null
        and ch.amount_sum >= 0 and ch.recorded_on <= p_date and v.visited_on <= p_date
    )
    and not exists (select from glow.appointments a where a.client_id = e.client_id and a.status = 'booked' and a.scheduled_on >= p_date)
$$;

create or replace function glow.retention_referred(p_root uuid)
returns table (client_id uuid, depth int)
language sql stable set search_path = pg_catalog, glow as $$
  with recursive chain(client_id, depth, path) as (
    select r.client_id, 1, array[r.referrer_id, r.client_id] from glow.retention_referrals r where r.referrer_id = p_root
    union all
    select r.client_id, c.depth + 1, c.path || r.client_id
    from chain c join glow.retention_referrals r on r.referrer_id = c.client_id
    where not r.client_id = any(c.path)
  )
  select client_id, depth from chain
$$;

create or replace function glow.retention_gold(p_date date)
returns table (client_id uuid, name text, revenue bigint, total_revenue bigint)
language sql stable set search_path = pg_catalog, glow as $$
  with revenues as (
    select c.id, c.name, sum(ch.amount_sum)::bigint as revenue
    from glow.charges ch join glow.clients c on c.id = ch.client_id
    where ch.recorded_on > (p_date - interval '12 months')::date and ch.recorded_on <= p_date
    group by c.id having sum(ch.amount_sum) > 0
  ), ranked as (
    select *, row_number() over (order by revenue desc, id) as rank, count(*) over () as clients,
      sum(revenue) over ()::bigint as total from revenues
  )
  select id, name, revenue, total from ranked where rank <= ceil(clients / 5.0)
  order by rank
$$;

revoke all on function glow.retention_touch_results(date), glow.retention_care_due(date),
  glow.retention_campaign_candidates(uuid, int, date), glow.retention_referred(uuid), glow.retention_gold(date) from public;
grant execute on function glow.retention_touch_results(date), glow.retention_care_due(date),
  glow.retention_campaign_candidates(uuid, int, date), glow.retention_referred(uuid), glow.retention_gold(date) to glow_app;

commit;

begin;

create table if not exists glow.retention_public_links (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  appointment_id uuid not null,
  visit_id uuid,
  kind text not null check (kind in ('booking', 'review')),
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  issued_at timestamptz not null default now(),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  scheduled_on date,
  scheduled_at time(0),
  service_id uuid,
  public_address text not null default '' check (length(public_address) <= 240),
  public_note text not null default '' check (length(public_note) <= 500),
  check (expires_at > issued_at and expires_at <= issued_at + interval '14 days'),
  check (
    (kind = 'booking' and visit_id is null and scheduled_on is not null and scheduled_at is not null)
    or (kind = 'review' and visit_id is not null and scheduled_on is null and scheduled_at is null
      and service_id is null and public_address = '' and public_note = '')
  ),
  foreign key (cabinet_id, client_id, appointment_id) references glow.appointments (cabinet_id, client_id, id),
  foreign key (cabinet_id, client_id, visit_id) references glow.visits (cabinet_id, client_id, id),
  foreign key (cabinet_id, service_id) references glow.services (cabinet_id, id)
);

create unique index if not exists retention_link_slot
  on glow.retention_public_links (cabinet_id, appointment_id, kind) where revoked_at is null;

create table if not exists glow.retention_reviews (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  visit_id uuid not null,
  rating smallint not null check (rating between 1 and 5),
  body text not null default '' check (length(body) <= 1000),
  submitted_at timestamptz not null default now(),
  primary key (cabinet_id, visit_id),
  foreign key (cabinet_id, client_id, visit_id) references glow.visits (cabinet_id, client_id, id)
);

do $$
declare relation text;
begin
  foreach relation in array array['retention_public_links', 'retention_reviews'] loop
    execute format('alter table glow.%I enable row level security', relation);
    if not exists (select from pg_policies where schemaname = 'glow' and tablename = relation and policyname = 'cabinet_access') then
      execute format('create policy cabinet_access on glow.%I to glow_app using (cabinet_id = glow.current_cabinet())', relation);
    end if;
    execute format('grant select, insert on glow.%I to glow_app', relation);
  end loop;
end $$;
grant update (revoked_at) on glow.retention_public_links to glow_app;

-- Без входа разрешается только определить кабинет по действующему секрету. Последующее чтение
-- и запись выполняются под обычной ролью и кабинетом, как на других экранах.
create or replace function glow.retention_public_resolve(p_hash text, p_kind text)
returns uuid
language sql stable security definer set search_path = pg_catalog, glow as $$
  select l.cabinet_id from glow.retention_public_links l
  where l.token_hash = p_hash and l.kind = p_kind and l.revoked_at is null and l.expires_at > now()
$$;
revoke all on function glow.retention_public_resolve(text, text) from public;
grant execute on function glow.retention_public_resolve(text, text) to glow_app;

create or replace function glow.retention_revoke_changed_booking()
returns trigger
language plpgsql set search_path = pg_catalog, glow as $$
begin
  update glow.retention_public_links set revoked_at = now()
  where cabinet_id = new.cabinet_id and appointment_id = new.id and kind = 'booking' and revoked_at is null;
  return new;
end
$$;
revoke all on function glow.retention_revoke_changed_booking() from public;

do $$
begin
  if not exists (select from pg_trigger where tgrelid = 'glow.appointments'::regclass and tgname = 'retention_revoke_changed_booking') then
    create trigger retention_revoke_changed_booking
    after update of status, scheduled_on, scheduled_at, service_id on glow.appointments
    for each row
    when ((old.status, old.scheduled_on, old.scheduled_at, old.service_id)
      is distinct from (new.status, new.scheduled_on, new.scheduled_at, new.service_id))
    execute function glow.retention_revoke_changed_booking();
  end if;
end
$$;

commit;
