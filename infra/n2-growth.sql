begin;
alter table glow.clients
  add column if not exists archived_at timestamptz,
  add column if not exists archive_before_at timestamptz,
  add column if not exists archive_change_id uuid,
  add column if not exists archive_changed_at timestamptz;
grant update (archived_at, archive_before_at, archive_change_id, archive_changed_at) on glow.clients to glow_app;
create index if not exists clients_archive_idx on glow.clients (cabinet_id, archived_at desc, id) where archived_at is not null;

create table if not exists glow.developer_feedback (
  cabinet_id uuid not null default glow.current_cabinet() references glow.cabinets,
  id uuid not null,
  body text not null check (length(btrim(body)) between 1 and 2000),
  submitted_at timestamptz not null default now(),
  primary key (cabinet_id, id)
);
alter table glow.developer_feedback enable row level security;
do $$ begin
  if not exists (
    select from pg_policies where schemaname = 'glow' and tablename = 'developer_feedback' and policyname = 'cabinet_access'
  ) then
    create policy cabinet_access on glow.developer_feedback to glow_app
      using (cabinet_id = glow.current_cabinet()) with check (cabinet_id = glow.current_cabinet());
  end if;
end $$;
grant select, insert on glow.developer_feedback to glow_app;
commit;
