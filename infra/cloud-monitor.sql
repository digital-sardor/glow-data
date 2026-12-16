-- Apply with the maintenance account only on the Glow Data test project.
create extension if not exists pg_cron;
create extension if not exists http with schema extensions;
create schema if not exists gd_ops;
revoke all on schema gd_ops from public,anon,authenticated,glow_app,glow_admin;
create table if not exists gd_ops.checks (
  id bigint generated always as identity primary key,
  checked_at timestamptz not null default clock_timestamp(),
  status int not null, elapsed_ms int not null, ok boolean not null
);
revoke all on gd_ops.checks from public,anon,authenticated,glow_app,glow_admin;
alter table gd_ops.checks add column if not exists backup_ok boolean;
alter table gd_ops.checks add column if not exists mirror_ok boolean;
create or replace function gd_ops.probe() returns boolean language plpgsql
set search_path=pg_catalog,pg_temp as $$
declare started timestamptz:=clock_timestamp(); code int:=0; valid boolean:=false; body text; backup_code int; backup_valid boolean:=false; mirror_valid boolean:=false;
begin
  if not pg_try_advisory_xact_lock(1760421401) then return false; end if;
  begin
    perform set_config('http.curlopt_timeout_ms','7000',true);
    select status,content into code,body from extensions.http_get('https://glow-data-test.vercel.app/api/health');
    valid:=code=200 and body::jsonb='{"ok":true}'::jsonb;
  exception when others then valid:=false;
  end;
  begin
    select status,content into backup_code,body from extensions.http_get('https://glow-data-test.vercel.app/api/health/backup');
    backup_valid:=backup_code=200 and body::jsonb='{"ok":true}'::jsonb;
  exception when others then backup_valid:=false;
  end;
  begin
    select status,content into backup_code,body from extensions.http_get('https://glow-data-test.vercel.app/api/health/recovery');
    mirror_valid:=backup_code=200 and body::jsonb='{"ok":true}'::jsonb;
  exception when others then mirror_valid:=false;
  end;
  insert into gd_ops.checks(status,elapsed_ms,ok,backup_ok,mirror_ok) values(coalesce(code,0),
    round(extract(epoch from (clock_timestamp()-started))*1000),coalesce(valid,false),coalesce(backup_valid,false),coalesce(mirror_valid,false));
  delete from gd_ops.checks where checked_at < now()-interval '30 days';
  return coalesce(valid and backup_valid and mirror_valid,false);
end $$;
revoke all on function gd_ops.probe() from public,anon,authenticated,glow_app,glow_admin;
select cron.schedule('glow-availability-v1','*/5 * * * *','select gd_ops.probe()');
select json_build_object('active',exists(select from cron.job where jobname='glow-availability-v1' and active)) as report;
