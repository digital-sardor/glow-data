-- Only on a newly provisioned, independent project, never on the source.
begin;
do $$ begin
  if session_user<>'postgres' or to_regnamespace('gd_ops') is not null or
     not exists(select from pg_roles where rolname='gd_mirror') then raise exception 'wrong target'; end if;
end $$;
create schema if not exists gd_vault;
revoke all on schema gd_vault from public,anon,authenticated,glow_app,glow_admin;
grant usage on schema gd_vault to gd_mirror;
create table if not exists gd_vault.archives (
  path text primary key, saved timestamptz not null default clock_timestamp(),
  body bytea not null, sha text not null, verified_at timestamptz
);
create table if not exists gd_vault.recovery (
 singleton boolean primary key default true check(singleton),
 restored_at timestamptz not null default clock_timestamp(), report jsonb not null
);
revoke all on all tables in schema gd_vault from public,anon,authenticated,glow_app,glow_admin,gd_mirror;
create or replace function gd_vault.store(p text,b bytea,h text) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if p !~ '^glow/v1/[0-9]{13}-[a-f0-9-]{36}\.enc$' or octet_length(b) not between 29 and 67108864
    or encode(sha256(b),'hex')<>h then raise exception 'invalid archive'; end if;
  perform pg_advisory_xact_lock(20881281);
  if exists(select from gd_vault.archives where path=p and sha=h) then return false; end if;
  if (select sum(octet_length(body)) from gd_vault.archives)>220000000 then raise exception 'review capacity'; end if;
  insert into gd_vault.archives(path,body,sha) values(p,b,h);
  return true;
end $$;
create or replace function gd_vault.read_copy(p text)
returns table(path text, body bytea,sha text) language sql security definer set search_path=pg_catalog,pg_temp as $$
  select a.path,a.body,a.sha from gd_vault.archives a where a.path=p or (p is null and a.verified_at is not null)
  order by a.saved desc limit 1
$$;
create or replace function gd_vault.confirm(p text,h text) returns boolean
language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  perform pg_advisory_xact_lock(20881281);
  update gd_vault.archives set verified_at=clock_timestamp() where path=p and sha=h and encode(sha256(body),'hex')=h;
  if not found then raise exception 'unverified'; end if;
  -- Retain the latest three independently verified generations.
  delete from gd_vault.archives where path in (select path from gd_vault.archives where verified_at is not null order by saved desc offset 3);
  return true;
end $$;
create or replace function gd_vault.restore_once(p text,h text,snapshot jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare t record; fk record; name text; cols text; expected jsonb; n bigint; diff bigint:=0;
  total bigint:=0; tables int:=0; links int:=0; seq jsonb; summary jsonb;
begin
  perform pg_advisory_xact_lock(20881281);
  if exists(select from gd_vault.recovery) or to_regnamespace('gd_ops') is not null or
    not exists(select from gd_vault.archives where path=p and sha=h and verified_at is not null) then
    raise exception 'restore refused'; end if;
  for t in select schemaname,tablename from pg_tables where schemaname in ('glow','admin') loop
    name:=format('%I.%I',t.schemaname,t.tablename);
    execute format('select count(*) from %s',name) into n;
    if n>0 and not (name='admin.tariffs' and n=2 or name in ('admin.settings','admin.ops_observations') and n=1)
      then raise exception 'target already used'; end if;
    execute format('alter table %s disable trigger user',name);
  end loop;
  for fk in select conrelid,conname from pg_constraint where contype='f' and connamespace in ('glow'::regnamespace,'admin'::regnamespace) loop
    execute format('alter table %s alter constraint %I deferrable initially deferred',fk.conrelid::regclass,fk.conname);
    links:=links+1;
  end loop;
  set constraints all deferred;
  delete from admin.tariffs;
  delete from admin.settings;
  delete from admin.ops_observations;
  for t in select schemaname,tablename from pg_tables where schemaname in ('glow','admin') loop
    name:=format('%I.%I',t.schemaname,t.tablename);
    expected:=(snapshot->>(t.schemaname||'.'||t.tablename))::jsonb;
    if jsonb_typeof(expected) is distinct from 'array' then raise exception 'missing relation'; end if;
    select string_agg(quote_ident(attname),',' order by attnum) into cols from pg_attribute
      where attrelid=name::regclass and attnum>0 and not attisdropped and attgenerated='';
    execute format('insert into %s (%s) overriding system value select %s from jsonb_populate_recordset(null::%s,$1)',name,cols,cols,name) using expected;
    get diagnostics n=row_count;
    total:=total+n; tables:=tables+1;
    execute format('with a as (select value from jsonb_array_elements($1)), b as (select to_jsonb(x) from %s x)
      select count(*) from ((table a except all table b) union all (table b except all table a)) d',name) into n using expected;
    diff:=diff+n;
  end loop;
  if diff<>0 or tables<94 or links<140 or (select count(*) from jsonb_object_keys(snapshot))<>tables+2
    then raise exception 'restore mismatch'; end if;
  set constraints all immediate;
  -- Never reactivate an existing browser session at the recovery site.
  delete from glow.sessions;
  delete from admin.sessions;
  for fk in select conrelid,conname from pg_constraint where contype='f' and connamespace in ('glow'::regnamespace,'admin'::regnamespace) loop
    execute format('alter table %s alter constraint %I not deferrable',fk.conrelid::regclass,fk.conname);
  end loop;
  for t in select schemaname,tablename from pg_tables where schemaname in ('glow','admin') loop
    execute format('alter table %I.%I enable trigger user',t.schemaname,t.tablename);
  end loop;
  for seq in select value from jsonb_array_elements((snapshot->>'sequences')::jsonb) loop
    if seq->>'schema' in ('admin','glow') and seq->>'value' is not null then
      perform setval(format('%I.%I',seq->>'schema',seq->>'name')::regclass,(seq->>'value')::bigint,true);
    end if;
  end loop;
  summary:=jsonb_build_object('tables',tables,'rows',total,'links',links,'differences',diff,
    'clients',(select count(*) from glow.clients),'visits',(select count(*) from glow.visits),
    'payments',(select count(*) from glow.payments),'sessionsRevoked',true);
  insert into gd_vault.recovery(report)values(summary);
  return summary;
end $$;
revoke all on all functions in schema gd_vault from public,anon,authenticated,glow_app,glow_admin;
grant execute on all functions in schema gd_vault to gd_mirror;
commit;

begin;
create table if not exists gd_vault.nights(
  archive text primary key references gd_vault.archives(path) on delete cascade,
  confirmed_at timestamptz not null default clock_timestamp()
);
revoke all on gd_vault.nights from public,anon,authenticated,glow_app,glow_admin,gd_mirror;
create or replace function gd_vault.mark_night(p text) returns boolean language plpgsql
security definer set search_path=pg_catalog,pg_temp as $$
begin
  insert into gd_vault.nights(archive)
    select path from gd_vault.archives where path=p and verified_at is not null
      and saved>now()-interval '1 hour' on conflict do nothing;
  return found;
end $$;
create or replace function gd_vault.status() returns jsonb language sql
security definer set search_path=pg_catalog,pg_temp as $$
  select jsonb_build_object('copies',count(*),
    'age',floor(extract(epoch from now()-max(saved))/60),
    'nightAge',(select floor(extract(epoch from now()-max(confirmed_at))/60) from gd_vault.nights),
    'restored',exists(select from gd_vault.recovery))
    from gd_vault.archives where verified_at is not null
$$;
revoke all on function gd_vault.mark_night(text),gd_vault.status() from public,anon,authenticated,glow_app,glow_admin;
grant execute on function gd_vault.mark_night(text),gd_vault.status() to gd_mirror;
commit;
