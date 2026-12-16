-- One-time import on the isolated restoration project. Only a digest of the temporary gate is stored here.
begin;
do $$ begin
 if to_regnamespace('gd_vault') is null or to_regnamespace('gd_ops') is not null or
   'REPLACE_WITH_SHA256' !~ '^[a-f0-9]{64}$' then raise exception 'wrong target or gate'; end if;
end $$;
insert into storage.buckets(id,name,public) values('demo-photos','demo-photos',false);
create table gd_vault.import_window(deadline timestamptz not null);
insert into gd_vault.import_window values(now()+interval '2 hours');
revoke all on gd_vault.import_window from public,anon,authenticated,gd_mirror;
create function gd_vault.allow_import() returns boolean language sql stable security definer
set search_path=pg_catalog,pg_temp as $$
  select encode(sha256(convert_to(coalesce(current_setting('request.headers',true)::jsonb->>'x-gd-restore',''),'UTF8')),'hex')='REPLACE_WITH_SHA256'
    and clock_timestamp() < (select deadline from gd_vault.import_window)
$$;
revoke all on function gd_vault.allow_import() from public;
grant usage on schema gd_vault to anon;
grant execute on function gd_vault.allow_import() to anon;
create policy gd_dr_add on storage.objects for insert to anon with check
 (bucket_id='demo-photos' and (select gd_vault.allow_import()));
create policy gd_dr_verify on storage.objects for select to anon using
 (bucket_id='demo-photos' and (select gd_vault.allow_import()));
commit;
