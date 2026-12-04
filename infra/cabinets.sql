begin;
create schema if not exists glow;
revoke all on schema glow from public;
grant usage on schema glow to glow_app;

create table if not exists glow.cabinets (
  id uuid primary key default gen_random_uuid()
);
create table if not exists glow.accounts (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null unique references glow.cabinets,
  email text not null unique check (email = lower(email)),
  password_hash text not null
);
create table if not exists glow.sessions (
  digest text primary key,
  account_id uuid not null references glow.accounts on delete cascade,
  expires_at timestamptz not null
);
create table if not exists glow.auth_attempts (
  email text primary key,
  started_at timestamptz not null,
  attempts integer not null
);
alter table glow.cabinets add column if not exists demo_as_of date;
alter table glow.auth_attempts add column if not exists source text not null default '';
alter table glow.auth_attempts add column if not exists purpose text not null default 'login';
do $$ begin
  if not exists(select from pg_constraint where conname='auth_attempt_scope' and conrelid='glow.auth_attempts'::regclass) then
    alter table glow.auth_attempts drop constraint auth_attempts_pkey;
    alter table glow.auth_attempts add constraint auth_attempt_scope primary key(email,source,purpose);
  end if;
end $$;
create index if not exists auth_attempt_age on glow.auth_attempts(started_at);
create index if not exists session_expiry on glow.sessions(expires_at);
grant select, insert on glow.cabinets, glow.accounts to glow_app;
grant select, insert, delete on glow.sessions to glow_app;
grant select, insert, update, delete on glow.auth_attempts to glow_app;

create table if not exists glow.clients (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references glow.cabinets,
  name text not null,
  unique (cabinet_id, id)
);
create table if not exists glow.visits (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null,
  client_id uuid not null,
  visited_on date not null,
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id)
);
create table if not exists glow.payments (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null,
  client_id uuid not null,
  amount_sum bigint not null check (amount_sum > 0),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id)
);
create table if not exists glow.photos (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null,
  client_id uuid not null,
  object_key uuid not null unique default gen_random_uuid(),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id)
);

-- Одна политика для всех данных кабинета. Без контекста запрос не видит строк.
do $$
declare
  relation text;
begin
  foreach relation in array array['clients','visits','payments','photos'] loop
    execute format('alter table glow.%I enable row level security', relation);
    execute format('drop policy if exists cabinet_access on glow.%I', relation);
    execute format('create policy cabinet_access on glow.%I to glow_app using
      (cabinet_id = nullif(current_setting(''glow.cabinet_id'', true), '''')::uuid)', relation);
    execute format('grant select on glow.%I to glow_app', relation);
  end loop;
end $$;
commit;
