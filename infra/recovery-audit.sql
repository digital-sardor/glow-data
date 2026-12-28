-- Install only in the dedicated recovery project. Keep hashes and encrypted bytes inside PostgreSQL.
begin;
do $$ begin
  if to_regnamespace('gd_ops') is not null or to_regclass('gd_vault.archives') is null or
     not exists(select from gd_vault.recovery) then raise exception 'expected sealed recovery project'; end if;
  if has_function_privilege('gd_mirror','gd_vault.restore_once(text,text,jsonb)','execute') then raise exception 'import still active'; end if;
end $$;
create extension if not exists pg_cron;
create table if not exists gd_vault.audit_log (
  checked_at timestamptz primary key default clock_timestamp(),
  counters jsonb not null
);
revoke all on gd_vault.audit_log from public,anon,authenticated,gd_mirror,glow_admin,glow_app;
create or replace function gd_vault.audit_summary()
returns jsonb language sql stable security invoker set search_path=pg_catalog,pg_temp as $$
with checked as materialized (
  select saved,verified_at,octet_length(body) bytes,
    encode(sha256(body),'hex')=sha as intact
  from gd_vault.archives
), copies as (
  select count(*) as total,count(*) filter(where not intact) as damaged,
    count(*) filter(where verified_at is null) as incomplete,
    count(*) filter(where verified_at is not null and intact) as usable,
    -- Count shared payloads once, in addition to the archive indexes.
    coalesce(sum(bytes),0) +
      (select coalesce(sum(octet_length(bytes)),0) from gd_vault.chunks) as occupied,
    max(saved) as newest,
    max(saved) filter(where verified_at is not null and intact) as latest_good
  from checked
), expected as (
  select object_key::text as name,byte_size as bytes from glow.photos where uploaded_at is not null
  union all
  select thumbnail_key::text,null from glow.photos where uploaded_at is not null and thumbnail_prepared_at is not null
), missing as (
  select count(*) n from expected e left join storage.objects o
    on o.bucket_id='demo-photos' and o.name=e.name
  where o.name is null or case when o.metadata->>'size' ~ '^[0-9]+$'
    then (o.metadata->>'size')::bigint<=0 or (e.bytes is not null and (o.metadata->>'size')::bigint<>e.bytes) else true end
), protected as (
  select exists(select from storage.buckets where id='demo-photos' and public is false)
    and not exists(select from pg_policies where schemaname='storage' and tablename='objects' and policyname in ('gd_dr_add','gd_dr_verify'))
    and not exists(select from pg_roles where rolname in ('glow_app','glow_admin','glow_auth') and rolcanlogin)
    and not has_function_privilege('gd_mirror','gd_vault.restore_once(text,text,jsonb)','execute')
    and not has_table_privilege('anon','glow.clients','select')
    and not has_table_privilege('gd_mirror','glow.clients','select') as ok
), measured as (
  select c.*,m.n,p.ok as sealed,
    (select max(confirmed_at) from gd_vault.nights) as last_night,
    (select count(*) from expected) as expected_count,
    (select count(*) from storage.objects where bucket_id='demo-photos') as restored_count
  from copies c cross join missing m cross join protected p
)
select jsonb_build_object(
  'ok',coalesce(total>0 and damaged=0 and incomplete=0 and latest_good=newest
     and latest_good between now()-interval '36 hours' and now() and occupied<=220000000 and n=0
     and gd_vault.chunks_intact()
     and expected_count>0 and restored_count>=expected_count and sealed
     and (now()<'2026-12-16 22:00:00+00'::timestamptz or last_night between now()-interval '36 hours' and now()),false),
  'copies',total,'usable',usable,'damaged',damaged,'unconfirmed',incomplete,'bytes',occupied,
  'ageMinutes',floor(extract(epoch from now()-latest_good)/60),
  'nightAgeMinutes',floor(extract(epoch from now()-last_night)/60),
  'expectedObjects',expected_count,'restoredObjects',restored_count,
  'missingOrWrongSize',n,'sealed',sealed)
from measured
$$;
create or replace function gd_vault.run_audit() returns jsonb language plpgsql security invoker
set search_path=pg_catalog,pg_temp as $$
declare result jsonb;
begin
  if not pg_try_advisory_xact_lock(20881282) then raise exception 'audit in progress'; end if;
  result:=gd_vault.audit_summary();
  insert into gd_vault.audit_log(counters) values(result);
  delete from gd_vault.audit_log where checked_at < now()-interval '30 days';
  return result;
end $$;
revoke all on function gd_vault.run_audit(),gd_vault.audit_summary() from public,anon,authenticated,gd_mirror,glow_admin,glow_app;
create or replace function gd_vault.last_integrity() returns jsonb
language sql stable security definer set search_path=pg_catalog,pg_temp as $$
 select jsonb_build_object('ok',coalesce((counters->>'ok')::boolean,false),
   'age',floor(extract(epoch from now()-checked_at)/60),
   'headroom',220000000-(select coalesce(sum(octet_length(body)),0) from gd_vault.archives)
     -(select coalesce(sum(octet_length(bytes)),0) from gd_vault.chunks))
 from gd_vault.audit_log order by checked_at desc limit 1
$$;
revoke all on function gd_vault.last_integrity() from public,anon,authenticated,glow_app,glow_admin;
grant execute on function gd_vault.last_integrity() to gd_mirror;
select cron.schedule('glow-archive-integrity-v1','12 0,6,12,18 * * *','select gd_vault.run_audit()');
commit;
select gd_vault.run_audit();
