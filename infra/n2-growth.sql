begin;
alter table glow.clients add column if not exists archived_at timestamptz;
grant update (archived_at) on glow.clients to glow_app;
commit;
