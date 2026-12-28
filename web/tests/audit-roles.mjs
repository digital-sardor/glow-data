import assert from 'node:assert/strict'
import postgres from 'postgres'
const url=new URL(process.env.APP_DATABASE_URL)
assert.equal(url.hostname,'127.0.0.1')
const client=postgres(url.href,{max:1})
try {
 const [counts]=await client`select count(*)::int as broad from pg_tables t
 where t.schemaname='glow' and tablename in ('cabinets','accounts','sessions','auth_attempts')
 and has_table_privilege(current_user,format('%I.%I',schemaname,tablename),'SELECT,INSERT,UPDATE,DELETE')`
 assert.equal(counts.broad,0,'G11-02 · приложение не должно читать общие таблицы входа')
 const [privateCache]=await client`select
   has_schema_privilege(current_user,'gd_cache','usage') as schema_access,
   (select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace
     where n.nspname='gd_cache' and c.relkind in ('r','v') and has_table_privilege(c.oid,'SELECT')) as tables`
 assert.deepEqual(privateCache,{schema_access:false,tables:0})
} finally {await client.end()}
const auth=new URL(process.env.AUTH_DATABASE_URL)
assert.equal(auth.hostname,'127.0.0.1')
const db=postgres(auth.href,{max:1})
try {
 const [row]=await db`select current_user as role,has_table_privilege('glow.clients','SELECT') as records,has_table_privilege('glow.photos','SELECT') as photos`
 assert.deepEqual(row,{role:'glow_auth',records:false,photos:false})
 console.log('PASS G11-02')
} finally {await db.end()}
