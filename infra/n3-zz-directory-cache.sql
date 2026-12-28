-- Derived cache stamps only. No session, contact or request data lives here.
-- A missing/cleared stamp is never a valid cache hit.
begin;
create schema if not exists gd_cache;
revoke all on schema gd_cache from public;
create table if not exists gd_cache.directory_versions(
 cabinet_id uuid primary key, stamp uuid not null default gen_random_uuid()
);
revoke all on gd_cache.directory_versions from public,glow_app,glow_auth,glow_admin;
-- Refresh after each statement, not each imported client. Both sides of
-- updates are included. A concurrent rollback rolls back its stamp too.
create or replace function gd_cache.bump_directory() returns trigger
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if TG_OP='TRUNCATE' or TG_TABLE_SCHEMA='admin' and TG_TABLE_NAME in ('settings','flags') then
    update gd_cache.directory_versions set stamp=gen_random_uuid()
    where cabinet_id='00000000-0000-0000-0000-000000000000';
  elsif TG_TABLE_NAME='cabinets' then
    delete from gd_cache.directory_versions v using old_rows r where r.id=v.cabinet_id;
  else
    execute 'insert into gd_cache.directory_versions(cabinet_id) select distinct cabinet_id from ('||
      case TG_OP when 'INSERT' then 'select cabinet_id from new_rows'
        when 'DELETE' then 'select cabinet_id from old_rows'
        else 'select cabinet_id from old_rows union all select cabinet_id from new_rows' end ||
      ') changed where cabinet_id is not null order by cabinet_id
       on conflict (cabinet_id) do update set stamp=excluded.stamp';
  end if;
  return null;
end $$;
revoke all on function gd_cache.bump_directory() from public;
insert into gd_cache.directory_versions(cabinet_id) values('00000000-0000-0000-0000-000000000000')
 on conflict(cabinet_id) do update set stamp=excluded.stamp;
insert into gd_cache.directory_versions(cabinet_id) select id from glow.cabinets on conflict do nothing;

do $$
declare rel regclass;
begin
  foreach rel in array array['glow.clients','glow.visits','glow.appointments','glow.charges','glow.payments',
    'glow.photos','glow.plans','glow.plan_steps','glow.agreements','glow.client_notes','glow.services',
    'glow.cabinet_prefs','admin.subscriptions','admin.blocks','admin.flags','admin.settings']::regclass[] loop
    execute format('create or replace trigger directory_added after insert on %s referencing new table as new_rows
      for each statement execute function gd_cache.bump_directory()',rel);
    execute format('create or replace trigger directory_updated after update on %s referencing new table as new_rows old table as old_rows
      for each statement execute function gd_cache.bump_directory()',rel);
    execute format('create or replace trigger directory_removed after delete on %s referencing old table as old_rows
      for each statement execute function gd_cache.bump_directory()',rel);
    execute format('create or replace trigger directory_cleared after truncate on %s
      for each statement execute function gd_cache.bump_directory()',rel);
  end loop;
end $$;
create or replace trigger directory_forgotten after delete on glow.cabinets referencing old table as old_rows
  for each statement execute function gd_cache.bump_directory();

-- A single definition of active access for both the ordinary session
-- resolver and multi-request validation. This private view is available
-- only to the function owner, never to the login or cabinet roles.
create or replace view gd_cache.active_sessions as
  select s.digest,a.email,a.cabinet_id from glow.sessions s
    join glow.accounts a on a.id=s.account_id
  where s.expires_at>now() and not exists (
    select from admin.blocks b where b.cabinet_id=a.cabinet_id and b.blocked
  );
revoke all on gd_cache.active_sessions from public,glow_app,glow_auth,glow_admin;
create or replace function glow.session_identity(fingerprint text)
returns table(email text,cabinet_id uuid) language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
  select s.email,s.cabinet_id from gd_cache.active_sessions s where s.digest=fingerprint
$$;

-- A set-based join validates all supplied sessions against the same snapshot.
-- No directory content, email, fingerprint or cabinet identifier is returned.
create or replace function glow.directory_tickets(fingerprints text[])
returns table(position_no bigint,ticket text)
 language sql stable security definer set search_path=pg_catalog,pg_temp as $$
  select f.n, local.stamp::text || ':' || shared.stamp::text || ':' || glow.business_date()::text
  from unnest(fingerprints) with ordinality f(digest,n)
  left join gd_cache.active_sessions a on a.digest=f.digest
  left join gd_cache.directory_versions local on local.cabinet_id=a.cabinet_id
  left join gd_cache.directory_versions shared on shared.cabinet_id='00000000-0000-0000-0000-000000000000'
$$;
revoke all on function glow.directory_tickets(text[]) from public;
grant execute on function glow.directory_tickets(text[]) to glow_app;
create or replace function glow.directory_ticket(fingerprint text) returns text
 language sql stable set search_path=pg_catalog,pg_temp as $$
  select t.ticket from glow.directory_tickets(array[fingerprint]) t
$$;
revoke all on function glow.directory_ticket(text) from public;
grant execute on function glow.directory_ticket(text) to glow_app;
commit;
