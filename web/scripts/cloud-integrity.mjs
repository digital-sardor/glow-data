// Один SELECT на тестовом проекте. База возвращает только агрегаты, без путей и данных клиентов.
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";

const query=`
  with expected as (
    select object_key::text as name,byte_size as bytes from glow.photos where uploaded_at is not null
    union all
    select thumbnail_key::text,null from glow.photos where uploaded_at is not null and thumbnail_prepared_at is not null
  ), files as (
    select name,created_at,case when metadata->>'size' ~ '^[0-9]+$' then (metadata->>'size')::bigint end bytes
    from storage.objects where bucket_id='demo-photos'
  ), extra as (
    select f.* from files f where not exists(select from expected e where e.name=f.name)
  ), orphan as (
    select * from extra f where not exists(
      select from glow.photos p where f.name in
        (p.object_key::text,p.thumbnail_key::text,'incoming/'||p.object_key::text)
    )
  )
  select json_build_object(
    'privateBucket',exists(select from storage.buckets where id='demo-photos' and public is false),
    'expected',count(*),'stored',(select count(*) from files),
    'extra',(select count(*) from extra),
    'unlinked',(select count(*) from orphan),
    'unlinkedOver24h',(select count(*) from orphan where created_at<now()-interval '24 hours'),
    'extraOver24h',(select count(*) from extra where created_at<now()-interval '24 hours'),
    'missing',count(*) filter(where f.name is null),
    'sizeUnknown',count(*) filter(where f.name is not null and f.bytes is null),
    'sizeMismatch',count(*) filter(where f.bytes=0 or f.bytes<>e.bytes),
    'duplicateKeys',count(*)-count(distinct e.name)
  ) as report
  from expected e left join files f using(name)
`;

try {
  const result=execFileSync(process.execPath,[fileURLToPath(new URL("./cloud-sql.mjs",import.meta.url))],{
    input:query,encoding:"utf8",stdio:["pipe","pipe","pipe"],timeout:60000,
    env:{...process.env,CLOUD_SUPABASE_REF:"omvegxoyyvfyorehybag"}
  });
  const {privateBucket,expected,stored,extra,unlinked,unlinkedOver24h,extraOver24h,missing,sizeUnknown,sizeMismatch,duplicateKeys}=JSON.parse(result);
  const ok=privateBucket===true && expected>0 && stored===expected+extra && [extraOver24h,missing,sizeUnknown,sizeMismatch,duplicateKeys].every(n=>n===0);
  console.log(JSON.stringify({ok,privateBucket,expected,stored,extra,unlinked,unlinkedOver24h,extraOver24h,missing,sizeUnknown,sizeMismatch,duplicateKeys}));
  if(!ok)process.exitCode=1;
} catch {
  console.error("Связность базы и хранилища не подтверждена. Проверьте подключение Supabase CLI.");
  process.exitCode=1;
}
