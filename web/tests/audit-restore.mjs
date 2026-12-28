// Disposable, local database. No files or persistent accounts outside the fixture.
import {isolatedPanel} from './n3-admin-fresh-install.mjs'
import {readFileSync} from 'node:fs'
import {randomBytes,randomUUID} from 'node:crypto'
import {pack,unpack,digest} from '../lib/recovery-format.ts'
import assert from 'node:assert/strict'
assert.equal(new URL(process.env.TEST_BASE_URL).hostname,'127.0.0.1')
let stage='setup'
try{
await isolatedPanel(async({fixture,database})=>{
 assert.ok(database.startsWith('aa_test_'))
 stage='roles'
 fixture("do $$ begin if not exists(select from pg_roles where rolname='gd_mirror') then create role gd_mirror nologin; end if; if not exists(select from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;end $$;")
 stage='vault'
 fixture(readFileSync('../infra/recovery-vault.sql','utf8'))
 fixture(readFileSync('../infra/recovery-parts.sql','utf8'))
 stage='source'
 const sections=JSON.parse(fixture(`
 begin;
 with c as (insert into glow.cabinets default values returning id),
 a as (insert into glow.accounts(cabinet_id,email,password_hash) select id,'client@example.test','disabled' from c returning id)
 insert into glow.sessions(digest,account_id,expires_at) select encode(sha256(gen_random_uuid()::text::bytea),'hex'),id,now()+interval '1 hour' from a;
 with a as (insert into admin.owners(email) values ('owner@example.test') returning id)
 insert into admin.sessions(digest,owner_id,expires_at) select encode(sha256(gen_random_uuid()::text::bytea),'hex'),id,now()+interval '1 hour' from a;
 create temporary table section_data(section text,payload text);
 do $$ declare t record;begin
 for t in select schemaname,tablename from pg_tables where schemaname in ('admin','glow') loop
 execute format('insert into section_data select %L,coalesce(jsonb_agg(to_jsonb(r)),''''[]''''::jsonb)::text from %I.%I r',t.schemaname||'.'||t.tablename,t.schemaname,t.tablename);
 end loop;end $$;
 insert into section_data values('files','[]'),('sequences','[]');
 select json_agg(s) from section_data s;
 rollback;`.replaceAll("''''","''")))
 const rows=k=>JSON.parse(sections.find(x=>x.section===k).payload).length
 assert.equal(rows('glow.sessions'),1);assert.equal(rows('admin.sessions'),1)
 stage='roundtrip'
 const demo=Buffer.from('audit')
 sections.find(x=>x.section==='files').payload=JSON.stringify([{name:randomUUID(),size:String(demo.length),type:null}])
 const path='glow/v1/'+Date.now()+'-'+randomUUID()+'.enc',key=randomBytes(32)
 const chunks=new Map()
 const bytes=await pack({version:1,date:new Date().toISOString(),sections,files:[{data:demo.toString("base64"),sha256:digest(demo)}]},key,path,async(id,bytes)=>{chunks.set(id,bytes);return bytes}),sum=digest(bytes)
 const [id,block]=chunks.entries().next().value
 fixture(`set role gd_mirror;
 select gd_vault.store_chunk('${id}',decode('${block.toString('hex')}','hex'),'${digest(block)}');
 select gd_vault.store('${path}',decode('${bytes.toString('hex')}','hex'),'${sum}');
 select gd_vault.attach_chunks('${path}',array['${id}']);`)
 const saved=await unpack(bytes,key,path,async part=>{
  assert.equal(part,id)
  return Buffer.from(fixture(`set role gd_mirror; select encode(gd_vault.fetch_chunk('${part}'),'hex')`),'hex')
 })
 const payload=JSON.stringify(Object.fromEntries(saved.sections.map(a=>[a.section,a.payload]))).replaceAll("'","''")
 stage='restore'
 const [b,str,counts]=fixture(`
 set role gd_mirror;
 select gd_vault.confirm('${path}','${sum}');
 select gd_vault.restore_once('${path}','${sum}','${payload}'::jsonb);
 reset role;
 select json_build_array((select count(*) from glow.sessions),(select count(*) from admin.sessions),(select count(*) from glow.accounts),(select count(*) from admin.owners));`).split('\n')
 assert.equal(b,'t')
 const state=JSON.parse(counts),report=JSON.parse(str)
 assert.deepEqual(state,[0,0,1,1])
 assert.equal(report.differences,0)
 stage="rotate"
 for(let i=0;i<3;i++){
   const next='glow/v1/'+Date.now()+'-'+randomUUID()+'.enc'
   const index=await pack(saved,key,next,async part=>chunks.get(part))
   const sha=digest(index)
   fixture(`set role gd_mirror;
     select gd_vault.store('${next}',decode('${index.toString('hex')}','hex'),'${sha}');
     select gd_vault.attach_chunks('${next}',array['${id}']);
     select gd_vault.confirm('${next}','${sha}');`)
 }
 assert.equal(fixture("select count(*) from gd_vault.archives where verified_at is not null"),'3')
 assert.equal(fixture("select count(*) from gd_vault.chunks"),'1')
 assert.equal(fixture("select gd_vault.chunks_intact()"),'t')
 stage="rotation-at-capacity"
 // Use the actual vault functions with a scaled byte quota in the disposable database.
 const installParts=readFileSync('../infra/recovery-parts.sql','utf8')
 fixture(installParts.replaceAll("220000000","22000"))
 function rotate(size){
   const path='glow/v1/'+Date.now()+'-'+randomUUID()+'.enc'
   const bytes=randomBytes(size),sha=digest(bytes),root=randomBytes(100),hash=digest(root)
   fixture(`begin; set local role gd_mirror;
     select gd_vault.store_chunk('${sha}',decode('${bytes.toString('hex')}','hex'),'${sha}');
     select gd_vault.store('${path}',decode('${root.toString('hex')}','hex'),'${hash}');
     select gd_vault.attach_chunks('${path}',array['${sha}']);
     select gd_vault.confirm('${path}','${hash}'); commit;`)
   return path
 }
 const latest=()=>fixture("select string_agg(path,',' order by saved) from gd_vault.archives where verified_at is not null")
 const copies=Array.from({length:4},()=>rotate(6000))
 assert.equal(latest(),copies.slice(-3).join(','))
 assert.throws(()=>rotate(11000),e=>/mirror capacity/.test(String(e.stderr)))
 assert.equal(latest(),copies.slice(-3).join(','))
 assert.equal(fixture("select count(*) from gd_vault.chunks"),'3')
 fixture(installParts)
 stage="audit-status"
 const ddl=readFileSync('../infra/recovery-audit.sql','utf8')
 fixture("create table gd_vault.audit_log(checked_at timestamptz primary key,counters jsonb not null);"+
  ddl.slice(ddl.indexOf('create or replace function gd_vault.last_integrity'),ddl.indexOf('select cron.schedule')))
 fixture("insert into gd_vault.audit_log values(now(),jsonb_build_object('ok',true))")
 const audit=JSON.parse(fixture("set role gd_mirror;select gd_vault.last_integrity()"))
 assert.ok(audit.ok && audit.age<1 && audit.headroom>0)
 console.log(JSON.stringify({sessionsBefore:[1,1],sessionsAfter:state.slice(0,2),accountsAfter:state.slice(2),totalTables:report.tables,links:report.links,delta:report.differences}))
})
}catch(e){console.log(JSON.stringify({stage,error:e.name,dbCode:String(e.stderr||'').match(/ERROR: +[a-z ]+/i)?.[0]?.slice(0,72)}));process.exitCode=1}
