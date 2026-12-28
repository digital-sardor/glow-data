-- Close import capability after comparing database, file inventory and counts on the new project.
begin;
do $$ begin
  if to_regnamespace('gd_ops') is not null or not exists(
    select from gd_vault.recovery where (report->>'differences')::int=0 and (report->>'tables')::int>=94
  ) then raise exception 'unconfirmed recovery'; end if;
end $$;
drop policy if exists gd_dr_add on storage.objects;
drop policy if exists gd_dr_verify on storage.objects;
revoke usage on schema gd_vault from anon;
revoke execute on function gd_vault.restore_once(text,text,jsonb) from gd_mirror;
drop function if exists gd_vault.allow_import();
drop table if exists gd_vault.import_window;
alter role glow_app nologin;
alter role glow_admin nologin;
do $$ begin if exists(select from pg_roles where rolname='glow_auth') then alter role glow_auth nologin; end if; end $$;
commit;
