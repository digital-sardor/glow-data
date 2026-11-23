-- Расписание кабинета. Пн = 0, Вс = 6. Часы и даты — местные, Asia/Tashkent.
alter table glow.appointments
  add column if not exists duration_minutes integer check (duration_minutes between 1 and 1440),
  add column if not exists confirmed_at timestamptz,
  add column if not exists schedule_status_at timestamptz;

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
