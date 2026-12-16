-- Run as one transaction. Only aggregate counts leave the database.
-- No permanent tables, application writes or changes to replication settings.
set local lock_timeout='2s';
set local statement_timeout='45s';
create temporary table glow_drill_result(
  tables_checked int, rows_checked bigint, differences bigint, references_checked int,
  dangling bigint, required_tables int, unvalidated int
) on commit drop;
do $drill$
declare
  t record; fk record; object_name text; restored text; n bigint;
  total bigint:=0; tables int:=0; differences bigint:=0; refs int:=0;
  dangling bigint:=0; required int:=0; unvalidated int:=0;
begin
  for t in select c.oid, c.relname, ns.nspname from pg_class c
    join pg_namespace ns on ns.oid=c.relnamespace
    where ns.nspname in ('glow','admin') and c.relkind in ('r','p') and not c.relispartition
  loop
    object_name:=format('%I.%I',t.nspname,t.relname);
    restored:=format('drill_%s',t.oid);
    if object_name in ('glow.clients','glow.visits','glow.payments','glow.charges',
      'glow.stock_movements','glow.photos','admin.flags','admin.cabinet_notes') then
      required:=required+1;
    end if;
    -- Rebuild typed rows from their serialized form. Compare multisets, including duplicates.
    execute format('create temporary table %I on commit drop as
      select (jsonb_populate_record(null::%s,to_jsonb(src))).* from %s src',restored,object_name,object_name);
    get diagnostics n = row_count;
    tables:=tables+1; total:=total+n;
    execute format('with a as (select to_jsonb(x) from %s x),
      b as (select to_jsonb(x) from pg_temp.%I x)
      select count(*) from ((table a except all table b) union all (table b except all table a)) d',
      object_name,restored) into n;
    differences:=differences+n;
  end loop;
  for fk in select k.conrelid src,k.confrelid dst,k.convalidated,
    string_agg(format('c.%I is not null',a.attname),' and ') needed,
    string_agg(format('c.%I=p.%I',a.attname,b.attname),' and ') matched
    from pg_constraint k
    join pg_namespace ns on ns.oid=k.connamespace
    cross join lateral unnest(k.conkey,k.confkey) u(src,dst)
    join pg_attribute a on a.attrelid=k.conrelid and a.attnum=u.src
    join pg_attribute b on b.attrelid=k.confrelid and b.attnum=u.dst
    where ns.nspname in ('glow','admin') and k.contype='f'
    group by k.oid,k.conrelid,k.confrelid,k.convalidated
  loop
    execute format('select count(*) from pg_temp.drill_%s c where %s and
      not exists(select from pg_temp.drill_%s p where %s)',fk.src,fk.needed,fk.dst,fk.matched) into n;
    refs:=refs+1; dangling:=dangling+n;
    if not fk.convalidated then unvalidated:=unvalidated+1; end if;
  end loop;
  insert into pg_temp.glow_drill_result values(tables,total,differences,refs,dangling,required,unvalidated);
end $drill$;
select row_to_json(r) as report from pg_temp.glow_drill_result r;
