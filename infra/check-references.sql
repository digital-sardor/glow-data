-- Агрегаты без значений полей. Только связи между прикладными таблицами.
begin read only;
do $$
declare fk record; n bigint;
begin
  for fk in
    select k.conname, k.conrelid::regclass child, k.confrelid::regclass parent,
      string_agg(format('c.%I is not null',a.attname),' and ') required,
      string_agg(format('c.%I=p.%I',a.attname,b.attname),' and ') matched
    from pg_constraint k
    join pg_namespace ns on ns.oid=k.connamespace
    cross join lateral unnest(k.conkey,k.confkey) u(src,dst)
    join pg_attribute a on a.attrelid=k.conrelid and a.attnum=u.src
    join pg_attribute b on b.attrelid=k.confrelid and b.attnum=u.dst
    where ns.nspname in ('glow','admin') and k.contype='f'
    group by k.oid,k.conname,k.conrelid,k.confrelid
  loop
    execute format('select count(*) from %s c where %s and not exists(select from %s p where %s)',
      fk.child,fk.required,fk.parent,fk.matched) into n;
    if n>0 then raise notice '% % %',fk.child,fk.conname,n; end if;
  end loop;
end $$;
rollback;
