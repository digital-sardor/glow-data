-- The separate maintenance login receives no application role or direct table grants.
-- Create it separately with a fresh password. Never store a literal password in this file.
begin;
grant usage on schema gd_ops to gd_snapshot;
create or replace function gd_ops.snapshot_v1()
returns table(section text, payload text)
language plpgsql stable security definer set search_path=pg_catalog,pg_temp as $$
declare t record;
begin
  if session_user <> 'gd_snapshot' then raise exception 'maintenance role required'; end if;
  for t in select n.nspname,c.relname from pg_class c join pg_namespace n on c.relnamespace=n.oid
    where n.nspname in ('glow','admin') and c.relkind in ('r','p') and not c.relispartition
    order by n.nspname,c.relname
  loop
    section:=t.nspname||'.'||t.relname;
    execute format('select coalesce(jsonb_agg(to_jsonb(r)),''[]''::jsonb)::text from %I.%I r',t.nspname,t.relname) into payload;
    return next;
  end loop;
  section:='sequences';
  select coalesce(jsonb_agg(jsonb_build_object('schema',schemaname,'name',sequencename,'value',last_value)),'[]'::jsonb)::text
    into payload from pg_sequences where schemaname in ('glow','admin');
  return next;
  section:='files';
  select coalesce(jsonb_agg(jsonb_build_object('name',name,'size',metadata->>'size','type',metadata->>'mimetype') order by name),'[]'::jsonb)::text
    into payload from storage.objects where bucket_id='demo-photos';
  return next;
end $$;
revoke all on function gd_ops.snapshot_v1() from public,anon,authenticated,glow_app,glow_admin;
grant execute on function gd_ops.snapshot_v1() to gd_snapshot;
create or replace function gd_ops.rehearse_v1(snapshot jsonb)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare
  t record; fk record; object_name text; restored text; n bigint;
  total bigint:=0; tables int:=0; differences bigint:=0; refs int:=0;
  dangling bigint:=0; required int:=0; unvalidated int:=0;
  document jsonb;
begin
  if session_user <> 'gd_snapshot' then raise exception 'maintenance role required'; end if;
  -- The initial sender could pass a JSON string. Decode only one extra layer.
  if jsonb_typeof(snapshot)='string' then snapshot:=(snapshot#>>'{}')::jsonb; end if;
  if jsonb_typeof(snapshot) is distinct from 'object' then raise exception 'invalid document'; end if;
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
    document:=(snapshot->>(t.nspname||'.'||t.relname))::jsonb;
    if jsonb_typeof(document) is distinct from 'array' then raise exception 'missing section'; end if;
    execute format('create temporary table %I on commit drop as
      select * from jsonb_populate_recordset(null::%s,$1)',restored,object_name) using document;
    get diagnostics n = row_count;
    tables:=tables+1; total:=total+n;
    execute format('with a as (select value from jsonb_array_elements($1)),
      b as (select to_jsonb(x) from pg_temp.%I x)
      select count(*) from ((table a except all table b) union all (table b except all table a)) d',
      restored) into n using document;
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
  if required<>8 or unvalidated<>0 or tables+2<>(select count(*) from jsonb_object_keys(snapshot)) then
    raise exception 'schema mismatch';
  end if;
  return jsonb_build_object('tables',tables,'rows',total,'differences',differences,'links',refs,'dangling',dangling);
end $$;
revoke all on function gd_ops.rehearse_v1(jsonb) from public,anon,authenticated,glow_app,glow_admin;
grant execute on function gd_ops.rehearse_v1(jsonb) to gd_snapshot;
commit;
