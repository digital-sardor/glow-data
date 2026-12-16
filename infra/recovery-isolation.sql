-- Run with the maintenance CLI directly against the isolated project. No persistent changes.
begin;
do $$ begin
  if to_regnamespace('gd_vault') is null or to_regnamespace('gd_ops') is not null then raise exception 'wrong project'; end if;
end $$;
create temp table dr_counts(id uuid, expected int, seen int, other int) on commit drop;
insert into dr_counts(id,expected) select cabinet_id,count(*) from glow.clients group by cabinet_id;
grant select,update on dr_counts to glow_app;
grant glow_app to postgres with set true;
set local role glow_app;
do $$
declare a record;
begin
 if exists(select from glow.clients) then raise exception 'unscoped access'; end if;
 for a in select * from dr_counts loop
   perform set_config('glow.cabinet_id',a.id::text,true);
   update dr_counts set seen=(select count(*) from glow.clients),other=(select count(*) from glow.photos where cabinet_id<>a.id) where id=a.id;
 end loop;
 if exists(select from dr_counts where seen is distinct from expected or other is distinct from 0) then raise exception 'isolation mismatch'; end if;
end $$;
reset role;
select json_build_object('cabinets',count(*),'matches',count(*)filter(where seen=expected),'foreignPhotos',sum(other),'clientsSeen',sum(seen)) from dr_counts;
rollback;
