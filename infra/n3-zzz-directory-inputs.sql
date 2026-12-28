-- Read a bounded set of directory inputs for each authenticated session.
-- No cabinet identifier comes from the caller. Complex directories still
-- use the full window query with its own RLS context.
begin;
-- Bound the read for a name change even in a cabinet above the fast-path limit.
create index if not exists directory_name_order on glow.clients(cabinet_id,name collate "ru-x-icu",id);
create index if not exists directory_name_matches on glow.clients(cabinet_id,(lower(trim(regexp_replace(name,'[[:space:]]+',' ','g')) collate "ru-x-icu") collate "C"));
-- A rebuildable, private name index. Only identifiers and display names,
-- no phones, tags, notes, balances, session tokens or response bodies.
create unlogged table if not exists gd_cache.name_order (
  cabinet_id uuid primary key, entries text not null, distinct_names boolean not null, first_page text not null, total int not null
);
revoke all on gd_cache.name_order from public,anon,glow_app,glow_auth,glow_admin;
create or replace function gd_cache.refresh_names(ids uuid[]) returns void
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
begin
  if ids is null then return; end if;
  delete from gd_cache.name_order where cabinet_id=any(ids);
  insert into gd_cache.name_order
    select o.id,d.entries,d.unique_names,d.first_page,d.total from unnest(ids) o(id)
    cross join lateral (
      select string_agg(x.id::text||x.name,chr(31) order by x.pos) entries,
        count(*)=count(distinct lower(trim(regexp_replace(x.name,'[[:space:]]+',' ','g')) collate "ru-x-icu") collate "C") unique_names,
        string_agg(x.id::text||x.name,chr(31) order by x.pos) filter(where x.pos<=50) first_page,
        count(*) total
      from (select id,name,row_number() over (order by name collate "ru-x-icu",id) pos
            from glow.clients where cabinet_id=o.id order by name collate "ru-x-icu",id limit 513) x
      having count(*) between 1 and 512 and not bool_or(strpos(x.name,chr(31))>0)
    ) d;
end $$;
revoke all on function gd_cache.refresh_names(uuid[]) from public,anon,glow_app,glow_auth,glow_admin;
create or replace function gd_cache.index_names() returns trigger
 language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare ids uuid[];
begin
  if TG_OP='TRUNCATE' then truncate gd_cache.name_order; return null; end if;
  if TG_OP='INSERT' then select array_agg(distinct cabinet_id) into ids from new_rows;
  elsif TG_OP='DELETE' then select array_agg(distinct cabinet_id) into ids from old_rows;
  else
    -- One renamed client, still between the same neighbours. Do not
    -- normalize and re-sort every other name. A move between cabinets,
    -- tied names or a changed position goes through the full rebuild.
    with changed as materialized (
      select coalesce(o.cabinet_id,n.cabinet_id) cabinet_id, o.id, o.name before_name, n.name after_name,
        count(*) over(partition by coalesce(o.cabinet_id,n.cabinet_id)) changes
      from old_rows o full join new_rows n using(cabinet_id,id)
      where o.name is distinct from n.name
    ), single_change as materialized (
      select c.*,string_to_array(g.entries,chr(31)) items
      from changed c join gd_cache.name_order g using(cabinet_id)
      where c.changes=1 and c.before_name is not null and c.after_name is not null
        and g.distinct_names and strpos(c.after_name,chr(31))=0
    ), ranked as materialized (
      select *,array_position(items,id::text||before_name) pos from single_change
    ), patched as (
      update gd_cache.name_order g set
        entries=array_to_string(r.items[1:r.pos-1]||array[r.id::text||r.after_name]||r.items[r.pos+1:g.total],chr(31)),
        first_page=case when r.pos>50 then g.first_page else
          array_to_string(r.items[1:r.pos-1]||array[r.id::text||r.after_name]||r.items[r.pos+1:50],chr(31)) end
      from ranked r where g.cabinet_id=r.cabinet_id and r.pos is not null
        and (r.pos=1 or substr(r.items[r.pos-1],37) collate "ru-x-icu" < r.after_name)
        and (r.pos=g.total or substr(r.items[r.pos+1],37) collate "ru-x-icu" > r.after_name)
        and not exists(select from glow.clients x where x.cabinet_id=r.cabinet_id and x.id<>r.id
          and lower(trim(regexp_replace(x.name,'[[:space:]]+',' ','g')) collate "ru-x-icu") collate "C" =
              lower(trim(regexp_replace(r.after_name,'[[:space:]]+',' ','g')) collate "ru-x-icu") collate "C")
      returning g.cabinet_id
    )
    select array_agg(distinct cabinet_id) into ids from changed
      where cabinet_id not in (select cabinet_id from patched);
  end if;
  perform gd_cache.refresh_names(ids);
  return null;
end $$;
revoke all on function gd_cache.index_names() from public,anon,glow_app,glow_auth,glow_admin;
-- Run after the existing statement triggers, which serialize versions per cabinet.
create or replace trigger name_order_added after insert on glow.clients referencing new table as new_rows
 for each statement execute function gd_cache.index_names();
create or replace trigger name_order_removed after delete on glow.clients referencing old table as old_rows
 for each statement execute function gd_cache.index_names();
create or replace trigger name_order_updated after update on glow.clients referencing old table as old_rows new table as new_rows
 for each statement execute function gd_cache.index_names();
create or replace trigger name_order_cleared after truncate on glow.clients
 for each statement execute function gd_cache.index_names();
-- Exclude concurrent writes while installing/backfilling the projection.
truncate gd_cache.name_order;
select gd_cache.refresh_names(array(select id from glow.cabinets));
create index if not exists directory_extras on glow.clients(cabinet_id)
  where phone<>'' or source<>'' or contraindications<>'' or birthday is not null
     or cardinality(tags)>0 or contact_channel<>'' or archived_at is not null;
create or replace function glow.directory_inputs(fingerprints text[], tables boolean[], first_only boolean[])
returns table(position_no bigint, ticket text, day text, cards text, facts text, total integer)
language plpgsql stable security definer set search_path=pg_catalog,pg_temp set jit=off set plan_cache_mode=force_generic_plan as $$
#variable_conflict use_column
begin
  return query
  with allowed as materialized (
    select f.n, a.cabinet_id, first_only[f.n] is true as limited,
      ver.stamp::text||':'||g.stamp::text||':'||glow.business_date()::text as stamp
    from unnest(fingerprints) with ordinality f(digest,n)
    join gd_cache.active_sessions a on a.digest=f.digest
    join gd_cache.directory_versions ver on ver.cabinet_id=a.cabinet_id
    join gd_cache.directory_versions g on g.cabinet_id='00000000-0000-0000-0000-000000000000'
    left join admin.subscriptions sub on sub.cabinet_id=a.cabinet_id
    left join glow.cabinet_prefs pref on pref.cabinet_id=a.cabinet_id and pref.key='cabinet-tier'
    cross join admin.settings cfg
    where cardinality(fingerprints)<=64 and cardinality(tables)=cardinality(fingerprints)
      and cardinality(first_only)=cardinality(fingerprints)
      and (tables[f.n] is false or (
        admin.effective_tier(sub.tier,sub.status,sub.paid_until,sub.trial_until,cfg.downgrade_expired,pref.value)='pro' and not exists (
          select from admin.flags where feature='clientViews' and (cabinet_id is null or cabinet_id=a.cabinet_id))))
  ), owners as materialized (
    select cabinet_id, bool_and(limited) limited from allowed group by cabinet_id
  ), source as materialized (
    select o.cabinet_id,c.total,(case when c.distinct_names then '1' else '0' end)||
      (case when c.distinct_names and o.limited then c.first_page else c.entries end) as body
    from owners o join gd_cache.name_order c on c.cabinet_id=o.cabinet_id
    where not exists(select from glow.appointments a where a.cabinet_id=o.cabinet_id
        and a.status='booked' and a.scheduled_on>=glow.business_date()
        and not exists(select from glow.visits v where v.cabinet_id=o.cabinet_id and v.appointment_id=a.id))
      and not exists(select from glow.plans where cabinet_id=o.cabinet_id and status='active')
      and not exists(select from glow.photos where cabinet_id=o.cabinet_id and uploaded_at is not null)
      and not exists(select from glow.agreements where cabinet_id=o.cabinet_id and resolved_on is null)
      and not exists(select from glow.client_notes where cabinet_id=o.cabinet_id and pinned)
  ), rollup as (
    select d.cabinet_id, d.body, d.total, v.data from source d cross join lateral (
      select coalesce(json_agg(json_build_array(client_id, visits,first_visit,last_visit,
          revenue::text,balance::text, services,last_service))::text,'[]') as data
      from (
        select client_id,count(visited_on) visits,min(visited_on) first_visit,max(visited_on) last_visit,
          sum(charge) revenue,sum(received)-sum(charge) balance,
          array_agg(distinct label order by label) filter(where label is not null) services,
          (array_agg(label order by billed_on desc,billed_at desc,bill_id) filter(where label is not null and billed_on is not null))[1] last_service
        from (
          select client_id,visited_on,0::bigint charge,0::bigint received,null::text label,
            null::date billed_on,null::timestamptz billed_at,null::uuid bill_id
            from glow.visits where cabinet_id=d.cabinet_id
          union all
          select b.client_id,null,b.amount_sum,0,s.name,v.visited_on,v.created_at,b.id
            from glow.charges b
            left join glow.services s on s.cabinet_id=b.cabinet_id and s.id=b.service_id and b.reversal_of is null
            left join glow.visits v on v.cabinet_id=b.cabinet_id and v.id=b.visit_id and b.service_id is not null
            where b.cabinet_id=d.cabinet_id
          union all
          select client_id,null,0,case when kind='receipt' then amount_sum else -amount_sum end,null,null,null,null
            from glow.payments where cabinet_id=d.cabinet_id
        ) raw group by client_id
      ) history
    ) v where d.body is not null
  )
  select a.n,a.stamp,glow.business_date()::text,r.body,json_build_array(r.data::json,extra.rows)::text,r.total
  from allowed a join rollup r using(cabinet_id)
  cross join lateral (
    select bool_or(archived_at is not null) hidden,
      json_agg(json_build_array(id,phone,source,contraindications,birthday,tags,contact_channel)) as rows
    from glow.clients where cabinet_id=r.cabinet_id and (phone<>'' or source<>'' or contraindications<>'' or birthday is not null
        or cardinality(tags)>0 or contact_channel<>'' or archived_at is not null)
  ) extra where r.data is not null and not coalesce(extra.hidden,false);
end $$;
revoke all on function glow.directory_inputs(text[],boolean[],boolean[]) from public,anon,glow_auth,glow_admin;
grant execute on function glow.directory_inputs(text[],boolean[],boolean[]) to glow_app;
commit;
