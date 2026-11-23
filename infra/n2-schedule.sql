-- Расписание кабинета. Пн = 0, Вс = 6. Часы и даты — местные, Asia/Tashkent.
begin;
alter table glow.appointments
  add column if not exists duration_minutes integer check (duration_minutes between 1 and 1440),
  add column if not exists confirmed_at timestamptz,
  add column if not exists schedule_status_at timestamptz,
  add column if not exists schedule_changed_at timestamptz,
  add column if not exists schedule_revision integer not null default 0;

grant update (duration_minutes, confirmed_at) on glow.appointments to glow_app;

create or replace function glow.schedule_appointment_change() returns trigger
language plpgsql set search_path = pg_catalog as $$
begin
  if new.status is distinct from old.status then
    new.schedule_status_at := now();
  end if;
  if row(new.status, new.scheduled_on, new.scheduled_at, new.duration_minutes, new.service_id)
    is distinct from row(old.status, old.scheduled_on, old.scheduled_at, old.duration_minutes, old.service_id) then
    new.confirmed_at := null;
    new.schedule_changed_at := now();
    new.schedule_revision := old.schedule_revision + 1;
  end if;
  return new;
end;
$$;

drop trigger if exists schedule_appointment_change on glow.appointments;
create trigger schedule_appointment_change before update on glow.appointments
  for each row execute function glow.schedule_appointment_change();

create table if not exists glow.schedule_week (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  weekday smallint not null check (weekday between 0 and 6),
  starts_at time(0) not null,
  ends_at time(0) not null check (ends_at > starts_at),
  primary key (cabinet_id, weekday)
);

create table if not exists glow.schedule_exceptions (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  starts_on date not null,
  ends_on date not null check (ends_on between starts_on and starts_on + 365),
  kind text not null check (kind in ('off', 'vacation', 'hours')),
  starts_at time(0),
  ends_at time(0),
  check (
    (kind = 'hours' and starts_at is not null and ends_at is not null and ends_at > starts_at)
    or (kind <> 'hours' and starts_at is null and ends_at is null)
  ),
  unique (cabinet_id, starts_on)
);

alter table glow.schedule_week enable row level security;
alter table glow.schedule_exceptions enable row level security;
drop policy if exists schedule_week_cabinet on glow.schedule_week;
create policy schedule_week_cabinet on glow.schedule_week to glow_app using (cabinet_id = glow.current_cabinet());
drop policy if exists schedule_exceptions_cabinet on glow.schedule_exceptions;
create policy schedule_exceptions_cabinet on glow.schedule_exceptions to glow_app using (cabinet_id = glow.current_cabinet());
grant select, insert, delete on glow.schedule_week, glow.schedule_exceptions to glow_app;

-- Групповая запись подтверждается одной операцией. Ссылки внутри кабинета.
create table if not exists glow.schedule_courses (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  request_key uuid not null,
  created_at timestamptz not null default now(),
  unique (cabinet_id, request_key),
  unique (cabinet_id, client_id, id),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id)
);

alter table glow.appointments add column if not exists schedule_course_id uuid;
do $$ begin
  if not exists (select from pg_constraint where conname = 'schedule_appointment_course_fk' and conrelid = 'glow.appointments'::regclass) then
    alter table glow.appointments add constraint schedule_appointment_course_fk
      foreign key (cabinet_id, client_id, schedule_course_id) references glow.schedule_courses (cabinet_id, client_id, id);
  end if;
end $$;

create table if not exists glow.schedule_waitlist (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  earliest_on date,
  latest_on date,
  minutes integer not null check (minutes between 1 and 720),
  note text not null default '' check (length(note) <= 240),
  added_at timestamptz not null default now(),
  resolved_at timestamptz,
  check ((earliest_on is null and latest_on is null)
      or (earliest_on is not null and latest_on is not null and latest_on >= earliest_on)),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id)
);
create unique index if not exists schedule_waitlist_one_active
  on glow.schedule_waitlist (cabinet_id, client_id) where resolved_at is null;

alter table glow.schedule_courses enable row level security;
alter table glow.schedule_waitlist enable row level security;
drop policy if exists schedule_courses_cabinet on glow.schedule_courses;
create policy schedule_courses_cabinet on glow.schedule_courses to glow_app using (cabinet_id = glow.current_cabinet());
drop policy if exists schedule_waitlist_cabinet on glow.schedule_waitlist;
create policy schedule_waitlist_cabinet on glow.schedule_waitlist to glow_app using (cabinet_id = glow.current_cabinet());
grant select, insert on glow.schedule_courses, glow.schedule_waitlist to glow_app;
grant update (resolved_at) on glow.schedule_waitlist to glow_app;

-- На каждый день недели кабинет может назначить одно из двух мест работы.
create table if not exists glow.schedule_workplaces (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  slot smallint not null check (slot between 1 and 2),
  name text not null check (length(btrim(name)) between 1 and 80),
  address text not null check (length(btrim(address)) between 1 and 240),
  unique (cabinet_id, slot),
  unique (cabinet_id, id)
);
create table if not exists glow.schedule_workplace_days (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  weekday smallint not null check (weekday between 0 and 6),
  workplace_id uuid not null,
  primary key (cabinet_id, weekday),
  foreign key (cabinet_id, workplace_id) references glow.schedule_workplaces (cabinet_id, id) on delete cascade
);

alter table glow.schedule_workplaces enable row level security;
alter table glow.schedule_workplace_days enable row level security;
drop policy if exists schedule_workplaces_cabinet on glow.schedule_workplaces;
create policy schedule_workplaces_cabinet on glow.schedule_workplaces to glow_app using (cabinet_id = glow.current_cabinet());
drop policy if exists schedule_workplace_days_cabinet on glow.schedule_workplace_days;
create policy schedule_workplace_days_cabinet on glow.schedule_workplace_days to glow_app using (cabinet_id = glow.current_cabinet());
grant select, insert, delete on glow.schedule_workplaces, glow.schedule_workplace_days to glow_app;
grant update (name, address) on glow.schedule_workplaces to glow_app;

-- Календарь для чтения: в базе только хеш случайной ссылки, одно значение на кабинет.
create table if not exists glow.schedule_calendar_tokens (
  cabinet_id uuid primary key default glow.current_cabinet() references glow.cabinets,
  digest text not null unique check (digest ~ '^[0-9a-f]{64}$'),
  created_at timestamptz not null default now()
);

alter table glow.schedule_calendar_tokens enable row level security;
drop policy if exists schedule_calendar_cabinet on glow.schedule_calendar_tokens;
create policy schedule_calendar_cabinet on glow.schedule_calendar_tokens to glow_app using (cabinet_id = glow.current_cabinet());
grant select (cabinet_id, created_at), insert, delete on glow.schedule_calendar_tokens to glow_app;

-- Секретная ссылка подтверждает доступ только к обезличенным интервалам своего кабинета.
-- Не возвращаем кабинеты, имена, адреса или другие поля. Ни один идентификатор кабинета не приходит от клиента.
create or replace function glow.schedule_calendar_events(p_digest text) returns jsonb
language sql stable security definer set search_path = pg_catalog as $$
  select jsonb_build_object('tier', coalesce(p.value, 'pro'), 'events', coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', a.id,
      'start', to_char(((a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent') at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"'),
      'end', to_char((((a.scheduled_on + a.scheduled_at) at time zone 'Asia/Tashkent')
        + make_interval(mins => least(1440, coalesce(a.duration_minutes, s.minutes, 60)))) at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"'),
      'stamp', to_char(coalesce(a.schedule_changed_at, a.created_at) at time zone 'UTC', 'YYYYMMDD"T"HH24MISS"Z"'),
      'revision', a.schedule_revision
    ) order by a.scheduled_on, a.scheduled_at, a.id)
    from glow.appointments a
    left join glow.services s on s.cabinet_id = a.cabinet_id and s.id = a.service_id
    where a.cabinet_id = t.cabinet_id and a.status = 'booked'
      and a.scheduled_on between glow.business_date() - 31 and glow.business_date() + 366
  ), '[]'::jsonb))
  from glow.schedule_calendar_tokens t
  left join glow.cabinet_prefs p on p.cabinet_id = t.cabinet_id and p.key = 'cabinet-tier'
  where t.digest = p_digest and coalesce(p.value, 'pro') <> 'basic'
$$;
revoke all on function glow.schedule_calendar_events(text) from public;
grant execute on function glow.schedule_calendar_events(text) to glow_app;

commit;
