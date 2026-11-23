-- Чат K (D-034): поля клиента для блока «Клиенты» и заметки с закреплением.
-- Запускается после practice.sql: нужны glow.current_cabinet() и glow.business_date().
begin;

alter table glow.clients
  add column if not exists birthday date,
  add column if not exists tags text[] not null default '{}',
  add column if not exists contact_channel text not null default '',
  add column if not exists created_on date;
-- Старые строки остаются без даты заведения: её нельзя выдумать задним числом.
alter table glow.clients alter column created_on set default glow.business_date();

alter table glow.clients drop constraint if exists client_contact_channel;
alter table glow.clients add constraint client_contact_channel
  check (contact_channel in ('', 'phone', 'telegram', 'whatsapp'));
alter table glow.clients drop constraint if exists client_tags_shape;
alter table glow.clients add constraint client_tags_shape
  check (cardinality(tags) <= 12 and array_position(tags, '') is null);
alter table glow.clients drop constraint if exists client_birthday_range;
alter table glow.clients add constraint client_birthday_range
  check (birthday is null or birthday between date '1900-01-01' and date '2030-12-31');

create index if not exists client_tags on glow.clients using gin (tags);

create table if not exists glow.client_notes (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  client_id uuid not null,
  body text not null check (length(btrim(body)) between 1 and 1000),
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  unique (cabinet_id, id),
  foreign key (cabinet_id, client_id) references glow.clients (cabinet_id, id)
);
create index if not exists client_notes_client on glow.client_notes (cabinet_id, client_id, created_at desc);

-- Та же политика кабинета, что у всех данных (AGENTS.md, правило 2).
alter table glow.client_notes enable row level security;
drop policy if exists cabinet_access on glow.client_notes;
create policy cabinet_access on glow.client_notes to glow_app using (cabinet_id = glow.current_cabinet());
grant select, insert, delete on glow.client_notes to glow_app;
grant update (pinned) on glow.client_notes to glow_app;
grant update (birthday, tags, contact_channel) on glow.clients to glow_app;

-- Настройки кабинета (D-043): выбранный период «Финансов» и «Аналитики», скрытая лента «Первые шаги»,
-- показанные одноразовые подсказки. Хранятся в кабинете, а не в браузере — видны на всех устройствах.
create table if not exists glow.cabinet_prefs (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  key text not null check (key ~ '^[a-z0-9:-]{1,48}$'),
  value text not null check (length(value) <= 400),
  updated_at timestamptz not null default now(),
  primary key (cabinet_id, key)
);
alter table glow.cabinet_prefs enable row level security;
drop policy if exists cabinet_access on glow.cabinet_prefs;
create policy cabinet_access on glow.cabinet_prefs to glow_app using (cabinet_id = glow.current_cabinet());
grant select, insert on glow.cabinet_prefs to glow_app;
grant update (value, updated_at) on glow.cabinet_prefs to glow_app;

commit;
