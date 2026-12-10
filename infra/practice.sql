begin;

create or replace function glow.current_cabinet() returns uuid
language sql stable as $$
  select nullif(current_setting('glow.cabinet_id', true), '')::uuid
$$;

create or replace function glow.business_date() returns date
language sql stable as $$
  select (now() at time zone 'Asia/Tashkent')::date
$$;

alter table glow.clients
  alter column cabinet_id set default glow.current_cabinet(),
  add column if not exists phone text not null default '',
  add column if not exists source text not null default '',
  add column if not exists contraindications text not null default '',
  add column if not exists notes text not null default '';

create table if not exists glow.services (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  name text not null check (length(btrim(name)) between 1 and 160),
  price_sum bigint check (price_sum >= 0),
  minutes integer check (minutes > 0),
  unique (cabinet_id, id),
  unique (cabinet_id, name)
);

create table if not exists glow.plans (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet(),
  client_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 160),
  status text not null default 'active' check (status in ('active', 'completed', 'stopped')),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id),
  unique (cabinet_id, client_id, id)
);

create table if not exists glow.plan_steps (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet(),
  client_id uuid not null,
  plan_id uuid not null,
  service_id uuid not null,
  position integer not null check (position > 0),
  window_from date,
  window_to date,
  estimate_sum bigint check (estimate_sum >= 0),
  status text not null default 'proposed'
    check (status in ('proposed', 'agreed', 'booked', 'done', 'postponed', 'declined')),
  check ((window_from is null and window_to is null) or
    (window_from is not null and window_to is not null and window_to >= window_from)),
  foreign key (cabinet_id, client_id, plan_id) references glow.plans (cabinet_id, client_id, id),
  foreign key (cabinet_id, service_id) references glow.services (cabinet_id, id),
  unique (cabinet_id, client_id, id),
  unique (cabinet_id, plan_id, position)
);

create table if not exists glow.appointments (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet(),
  client_id uuid not null,
  service_id uuid,
  plan_step_id uuid,
  scheduled_on date not null,
  scheduled_at time(0) not null,
  created_at timestamptz not null default now(),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id),
  foreign key (cabinet_id, service_id) references glow.services (cabinet_id, id),
  foreign key (cabinet_id, client_id, plan_step_id) references glow.plan_steps (cabinet_id, client_id, id),
  unique (cabinet_id, client_id, id),
  unique (cabinet_id, plan_step_id)
);

-- Повтор быстрой записи проверяется отдельно от занятости времени.
alter table glow.appointments
  add column if not exists booking_request_key uuid,
  add column if not exists booking_request_hash text;
create unique index if not exists appointment_booking_request_key
  on glow.appointments (cabinet_id, booking_request_key) where booking_request_key is not null;

alter table glow.visits
  alter column cabinet_id set default glow.current_cabinet(),
  add column if not exists appointment_id uuid,
  add column if not exists request_key uuid,
  add column if not exists notes text not null default '',
  add column if not exists created_at timestamptz not null default now();

create unique index if not exists visit_client_id on glow.visits (cabinet_id, client_id, id);
create unique index if not exists one_visit_per_appointment on glow.visits (cabinet_id, appointment_id);
create unique index if not exists visit_request_key on glow.visits (cabinet_id, request_key);

alter table glow.payments
  alter column cabinet_id set default glow.current_cabinet(),
  add column if not exists recorded_on date not null default glow.business_date(),
  add column if not exists method text not null default 'unspecified'
    check (method in ('cash', 'transfer', 'card', 'unspecified')),
  add column if not exists kind text not null default 'receipt' check (kind in ('receipt', 'refund')),
  add column if not exists visit_id uuid,
  add column if not exists request_key uuid,
  add column if not exists reversal_of uuid,
  add column if not exists note text not null default '';

create unique index if not exists payment_client_id on glow.payments (cabinet_id, client_id, id);
create unique index if not exists payment_request_key on glow.payments (cabinet_id, request_key);
create unique index if not exists one_payment_reversal on glow.payments (cabinet_id, reversal_of);

create table if not exists glow.charges (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet(),
  client_id uuid not null,
  visit_id uuid,
  service_id uuid,
  recorded_on date not null default glow.business_date(),
  amount_sum bigint not null,
  discount_sum bigint not null default 0 check (discount_sum >= 0),
  reversal_of uuid,
  note text not null default '',
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id),
  foreign key (cabinet_id, client_id, visit_id) references glow.visits (cabinet_id, client_id, id),
  foreign key (cabinet_id, service_id) references glow.services (cabinet_id, id),
  unique (cabinet_id, client_id, id),
  unique (cabinet_id, reversal_of),
  foreign key (cabinet_id, client_id, reversal_of) references glow.charges (cabinet_id, client_id, id)
);

alter table glow.charges add column if not exists request_key uuid;
create unique index if not exists charge_request_key on glow.charges (cabinet_id, request_key);

create table if not exists glow.products (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  name text not null check (length(btrim(name)) between 1 and 160),
  unit text not null check (length(btrim(unit)) between 1 and 40),
  unique (cabinet_id, id),
  unique (cabinet_id, name)
);

create table if not exists glow.batches (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet(),
  product_id uuid not null,
  series text not null check (length(btrim(series)) between 1 and 80),
  expires_on date not null,
  unit_cost_sum bigint not null check (unit_cost_sum >= 0),
  foreign key (cabinet_id, product_id) references glow.products (cabinet_id, id),
  unique (cabinet_id, id),
  unique (cabinet_id, product_id, series)
);

create table if not exists glow.stock_movements (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet(),
  batch_id uuid not null,
  client_id uuid,
  visit_id uuid,
  recorded_on date not null default glow.business_date(),
  quantity_delta integer not null check (quantity_delta <> 0),
  unit_cost_sum bigint not null check (unit_cost_sum >= 0),
  reversal_of uuid,
  check ((client_id is null) = (visit_id is null)),
  foreign key (cabinet_id, batch_id) references glow.batches (cabinet_id, id),
  foreign key (cabinet_id, client_id, visit_id) references glow.visits (cabinet_id, client_id, id),
  unique (cabinet_id, batch_id, id),
  unique (cabinet_id, reversal_of),
  foreign key (cabinet_id, batch_id, reversal_of) references glow.stock_movements (cabinet_id, batch_id, id)
);

create table if not exists glow.agreements (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet(),
  client_id uuid not null,
  visit_id uuid,
  created_on date not null default glow.business_date(),
  note text not null check (length(btrim(note)) between 1 and 1000),
  window_from date,
  window_to date,
  resolved_on date,
  check ((window_from is null and window_to is null) or
    (window_from is not null and window_to is not null and window_to >= window_from)),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id),
  foreign key (cabinet_id, client_id, visit_id) references glow.visits (cabinet_id, client_id, id)
);

alter table glow.photos
  alter column cabinet_id set default glow.current_cabinet(),
  add column if not exists appointment_id uuid,
  add column if not exists visit_id uuid,
  add column if not exists kind text not null default 'control' check (kind in ('before', 'after', 'control')),
  add column if not exists angle text not null default '',
  add column if not exists content_type text,
  add column if not exists byte_size integer,
  add column if not exists created_at timestamptz not null default now(),
  add column if not exists uploaded_at timestamptz default now();

do $$
begin
  if not exists (select from pg_constraint where conname = 'practice_visit_appointment' and conrelid = 'glow.visits'::regclass) then
    alter table glow.visits add constraint practice_visit_appointment
      foreign key (cabinet_id, client_id, appointment_id) references glow.appointments (cabinet_id, client_id, id);
    alter table glow.payments add constraint practice_payment_visit
      foreign key (cabinet_id, client_id, visit_id) references glow.visits (cabinet_id, client_id, id),
      add constraint practice_payment_reversal
      foreign key (cabinet_id, client_id, reversal_of) references glow.payments (cabinet_id, client_id, id);
    alter table glow.photos add constraint practice_photo_appointment
      foreign key (cabinet_id, client_id, appointment_id) references glow.appointments (cabinet_id, client_id, id),
      add constraint practice_photo_visit
      foreign key (cabinet_id, client_id, visit_id) references glow.visits (cabinet_id, client_id, id);
  end if;
end $$;

create index if not exists appointments_by_day on glow.appointments (cabinet_id, scheduled_on, scheduled_at);
-- Статус записи (docs/domain.md: «Запись — клиент, время, услуга, статус»; находки T1 № 8, T3-02):
-- booked — записан; cancelled — отменена; no_show — не пришла. Завершённая запись — та, у которой есть визит.
alter table glow.appointments add column if not exists status text not null default 'booked';
do $$ begin
  if not exists (select from pg_constraint where conname = 'appointments_status_check') then
    alter table glow.appointments add constraint appointments_status_check check (status in ('booked', 'cancelled', 'no_show'));
  end if;
end $$;
create index if not exists visits_by_client on glow.visits (cabinet_id, client_id, visited_on desc);
create index if not exists charges_by_date on glow.charges (cabinet_id, recorded_on, client_id);
create index if not exists payments_by_date on glow.payments (cabinet_id, recorded_on, client_id);
create index if not exists stock_by_visit on glow.stock_movements (cabinet_id, client_id, visit_id);
create index if not exists photos_by_visit on glow.photos (cabinet_id, client_id, visit_id);
create index if not exists photos_by_appointment on glow.photos (cabinet_id, client_id, appointment_id);
create index if not exists agreements_by_client on glow.agreements (cabinet_id, client_id);

-- Профиль кабинета (D-026): имя специалиста и название кабинета. Одна строка на кабинет, та же политика доступа.
create table if not exists glow.profiles (
  cabinet_id uuid primary key default glow.current_cabinet() references glow.cabinets,
  owner_name text not null check (length(btrim(owner_name)) between 1 and 60),
  cabinet_title text check (cabinet_title is null or length(btrim(cabinet_title)) between 1 and 60),
  updated_at timestamptz not null default now()
);

-- All practice tables use the same transaction-local cabinet from the session.
do $$
declare
  relation text;
begin
  foreach relation in array array[
    'clients', 'services', 'plans', 'plan_steps', 'appointments', 'visits', 'payments',
    'charges', 'products', 'batches', 'stock_movements', 'agreements', 'photos', 'profiles'
  ] loop
    execute format('alter table glow.%I enable row level security', relation);
    execute format('drop policy if exists cabinet_access on glow.%I', relation);
    execute format('create policy cabinet_access on glow.%I to glow_app using
      (cabinet_id = glow.current_cabinet())', relation);
    execute format('grant select, insert on glow.%I to glow_app', relation);
  end loop;
end $$;

grant update (phone, name, source, contraindications, notes) on glow.clients to glow_app;
grant update (owner_name, cabinet_title, updated_at) on glow.profiles to glow_app;
grant update (scheduled_on, scheduled_at, status, plan_step_id) on glow.appointments to glow_app;
grant update (status) on glow.plans to glow_app;
grant update (window_from, window_to, estimate_sum, status) on glow.plan_steps to glow_app;
grant update (resolved_on) on glow.agreements to glow_app;
alter table glow.photos add column if not exists thumbnail_key uuid not null default gen_random_uuid();
alter table glow.photos add column if not exists thumbnail_prepared_at timestamptz;
alter table glow.photos add column if not exists thumbnail_failed_at timestamptz;
alter table glow.photos add column if not exists thumb_hash text check (length(thumb_hash) <= 64);
grant update (thumbnail_prepared_at, thumbnail_failed_at, thumb_hash) on glow.photos to glow_app;
grant update (object_key, thumbnail_key) on glow.photos to glow_app;
grant update (visit_id, uploaded_at) on glow.photos to glow_app;

create or replace function glow.reject_ledger_edit() returns trigger
language plpgsql as $$
begin
  raise exception 'Учётные записи исправляются обратной записью.' using errcode = 'P0001';
end;
$$;

create or replace trigger immutable_payment before update or delete on glow.payments
for each row execute function glow.reject_ledger_edit();
create or replace trigger immutable_charge before update or delete on glow.charges
for each row execute function glow.reject_ledger_edit();
create or replace trigger immutable_stock before update or delete on glow.stock_movements
for each row execute function glow.reject_ledger_edit();

commit;
