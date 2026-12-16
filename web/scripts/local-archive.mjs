// Зашифрованная копия только локального стенда. Не принимает адресов базы и хранилища.
import { randomBytes,randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { readFile,mkdir,rename,readdir,appendFile,rm,statfs,lstat,realpath,stat } from "node:fs/promises";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";
import { join,basename,sep } from "node:path";
import assert from "node:assert/strict";
import {mirrorArchive} from "./archive-mirror.mjs";
import {hash,objectName,each,readPart,writePart,inspectArchive} from "./archive-parts.mjs";
import { maintenance } from "./admin-local.mjs";
import { localStorage } from "./local-s3.mjs";
import {restoreObjects} from "./restore-objects.mjs";
import { GetObjectCommand } from "@aws-sdk/client-s3";

const root=fileURLToPath(new URL("../../",import.meta.url));
const base=join(root,"infra/.data/backups");
const envFile=join(root,"infra/.env.local");
const requested=process.argv[2];
const action=requested==="due"?"create":requested;
const isolate = process.argv.includes("--isolate-dangling");
assert.ok(["create","verify","status","audit","mirror","verify-copy"].includes(action));
assert.equal(process.env.DEMO_TARGET??"local","local");
assert.equal(process.env.PHOTO_ENDPOINT,"http://127.0.0.1:54332");
const {storage,bucket}=localStorage();
const docker=(tool,args,input)=>execFileSync("docker",["compose","--env-file","infra/.env.local","-f","infra/compose.yaml","exec","-T","db",tool,"-U","postgres",...args],
  {cwd:root,input,maxBuffer:256*1024*1024,stdio:["pipe","pipe","pipe"]});
const pattern=/^\d{13}-[0-9a-f-]{36}$/;
let phase="prepare";
let locked=false;
let key;
async function loadKey(existing){
  const env=parseEnv(await readFile(envFile,"utf8"));
  let k=env.GLOW_LOCAL_BACKUP_KEY;
  if(k===undefined && !existing && action==="create"){
    k=randomBytes(32).toString("hex");
    await appendFile(envFile,"\nGLOW_LOCAL_BACKUP_KEY="+k+"\n");
  }
  if(!/^[0-9a-f]{64}$/.test(k??""))throw Error("Key unavailable");
  key=Buffer.from(k,"hex");
}
const seal=(...args)=>writePart(key,...args);
const unseal=(...args)=>readPart(key,...args);
async function rows(sql){
  const [counts]=await sql`select (select count(*) from glow.cabinets) cabinets,
    (select count(*) from glow.clients) clients,(select count(*) from glow.visits) visits,
    (select count(*) from glow.payments) payments,(select count(*) from glow.charges) charges,
    (select count(*) from glow.batches) batches,(select count(*) from glow.stock_movements) movements,
    (select coalesce(sum(amount_sum),0) from glow.charges) revenue,
    (select coalesce(sum(case kind when 'receipt' then amount_sum else -amount_sum end),0) from glow.payments) cash,
    (select coalesce(sum(quantity_delta),0) from glow.stock_movements) delta`;
  const objects=await sql`select object_key as key,byte_size::text bytes,'original' kind from glow.photos where uploaded_at is not null
    union all select thumbnail_key,null,'thumb' from glow.photos where uploaded_at is not null and thumbnail_prepared_at is not null
    order by key`;
  return {counts:{...counts},objects:objects.map(x=>({...x}))};
}
async function read(Key){
  const response=await storage.send(new GetObjectCommand({Bucket:bucket,Key}));
  return Buffer.from(await response.Body.transformToByteArray());
}
async function create(id){
  const tmp=join(base,".pending-"+id);
  await mkdir(tmp,{mode:0o700});
  const source=maintenance();
  try{
    phase="snapshot";
    const meta=await source.begin("isolation level repeatable read read only",async sql=>{
      const [{token}]=await sql`select pg_export_snapshot() token`;
      // Historical archives can contain orphan admin records. Stop before
      // publishing a new snapshot that PostgreSQL cannot restore.
      phase="check cabinet references";
      for (const table of ["flags", "cabinet_notes"]) {
        const [check]=await sql`select exists(
          select 1 from ${sql("admin."+table)} a where a.cabinet_id is not null
          and not exists(select 1 from glow.cabinets c where c.id=a.cabinet_id)
        ) as orphan`;
        assert.equal(check.orphan,false,"Missing cabinet reference in admin."+table);
      }
      phase="snapshot";
      const state=await rows(sql);
      const dump=docker("pg_dump",["-Fc","--snapshot="+token,"-d","glow"]);
      await seal(tmp,id,"database",dump);
      return {...state,databaseHash:hash(dump),format:1};
    });
    phase="archive objects";
    await each(meta.objects,async(item,i)=>{
      const bytes=await read(item.key);
      if(item.bytes!==null)assert.equal(bytes.length,Number(item.bytes));
      item.sha=hash(bytes);
      await seal(tmp,id,objectName(i),bytes);
    });
    await seal(tmp,id,"manifest",Buffer.from(JSON.stringify(meta)));
    await rename(tmp,join(base,id));
  }catch(e){await rm(tmp,{recursive:true,force:true});throw e}
  finally{await source.end()}
}
async function verify(id,copy){
  const start=Date.now();
  phase="authenticate";
  const folder=copy??join(base,id);
  const meta=JSON.parse((await unseal(folder,id,"manifest")).toString());
  assert.equal(meta.format,1);
  const dump=await unseal(folder,id,"database");
  assert.equal(hash(dump),meta.databaseHash);
  const db=maintenance();
  const name="drill_"+randomUUID().replaceAll("-","");
  let created=false;
  try{
    phase="restore database";
    await db.unsafe("create database "+name+" template template0");
    created=true;
    const restore=(...sections)=>docker("pg_restore",["-d",name,"--exit-on-error","--single-transaction",...sections],dump);
    if(isolate)restore("--section=pre-data","--section=data");
    else restore();
    const restored=maintenance(name);
    let isolated=0;
    try{
      if(isolate){
        // Only the disposable restore database, before installing constraints.
        assert.match(name,/^drill_[0-9a-f]{32}$/);
        await restored.begin(async sql=>{
          await sql`create schema recovery`;
          for(const table of ["flags","cabinet_notes"]){
            const live=sql("admin."+table);
            const copy=sql("recovery."+table);
            await sql`create table ${copy} as select * from ${live} with no data`;
            const saved=await sql`with dangling as (
              delete from ${live} c where c.cabinet_id is not null and
                not exists(select from glow.cabinets b where b.id=c.cabinet_id) returning *
              ) insert into ${copy} select * from dangling`;
            isolated+=saved.count;
          }
        });
        restore("--section=post-data");
      }
      const state=await rows(restored);
      assert.deepEqual(state.counts,meta.counts);
      assert.deepEqual(state.objects,meta.objects.map(({sha,...o})=>o));
      await restored.begin(async sql=>{
        await sql`set local role glow_app`;
        const [r]=await sql`select count(*)::int n from glow.clients`;
        assert.equal(r.n,0);
      });
    }finally{await restored.end()}
    phase="restore objects";
    await restoreObjects(storage,name,meta.objects,i=>unseal(folder,id,objectName(i)));
    if(!copy)await seal(folder,id,(isolated?"rehearsed-":"verified-")+randomUUID(),Buffer.from(JSON.stringify({at:new Date().toISOString(),isolated})));
    console.log(JSON.stringify({id,verified:!isolated,isolated,copy:!!copy,elapsedMs:Date.now()-start,clients:meta.counts.clients,visits:meta.counts.visits,
       originals:meta.objects.filter(o=>o.kind==="original").length,thumbnails:meta.objects.filter(o=>o.kind==="thumb").length}));
  }finally{
    try{if(created)await db.unsafe("drop database "+name)}finally{await db.end()}
  }
}
async function run(){
  if(action==="verify-copy"){
    phase="check read-only archive";
    const path=process.argv[3];
    assert.ok(path && !isolate && process.argv.length===4);
    assert.ok((await lstat(path)).isDirectory());
    const folder=await realpath(path);
    const id=basename(folder);
    assert.ok(pattern.test(id));
    assert.ok(!folder.startsWith(base+sep));
    await loadKey(true);
    // A detached copy is read-only. Never fall back to a file from the original.
    const status=await inspectArchive(key,folder,id);
    assert.ok(status.verified);
    const separateVolume=(await stat(folder)).dev!==(await stat(root)).dev;
    await verify(id,folder);
    console.log(JSON.stringify({separateVolume,ageHours:status.ageHours}));
    return;
  }
  await mkdir(base,{recursive:true,mode:0o700});
  if(action==="create"){
    await mkdir(join(base,".creating"),{mode:0o700});
    locked=true;
  }
  const archives=(await readdir(base)).filter(n=>pattern.test(n)).sort();
  if(action==="mirror"){
    const destination=process.argv[3];
    if(!destination)throw Error("Нужен путь к каталогу на отдельном носителе");
    phase="verify encrypted copy on separate volume";
    await loadKey(true);
    console.log(JSON.stringify(await mirrorArchive({key,base,id:archives.at(-1),destination})));
    return;
  }
  if(action==="audit"){
    phase="inventory";
    await loadKey(true);
    const records=[];
    for(const id of archives.reverse()){
      try{
        const {ageHours,objects,integrity,verified,ready}=await inspectArchive(key,join(base,id),id);
        records.push({id,ageHours,objects,integrity,verified,ready});
      }catch{
        records.push({id,integrity:false,verified:false,ready:false});
      }
    }
    // Резервный кандидат не должен скрывать проблему последней копии.
    console.log(JSON.stringify({records,candidate:records.find(r=>r.verified)?.id??null}));
    if(!records[0]?.ready || records.some(r=>!r.integrity))process.exitCode=1;
    return;
  }
  if(requested==="due"){
    const latest=archives.at(-1);
    if(latest && Date.now()-Number(latest.slice(0,13))<86400000){
      await loadKey(true);
      const folder=join(base,latest);
      phase="check current archive";
      if(!(await inspectArchive(key,folder,latest)).ready)throw Error("Latest backup needs review");
      console.log("Current archive verified, no additional copy required");
      return;
    }
    const free=await statfs(base);
    if(archives.length>=30 || free.bavail*free.bsize<5*1024**3){
      phase="capacity: review local storage";
      throw Error("Capacity");
    }
    const active=execFileSync("docker",[...compose.slice(0,5),"ps","--services","--status","running"],
      {cwd:root,encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim().split("\n");
    if(!active.includes("db") || !active.includes("storage")){
      console.log("Local services stopped, backup deferred");
      return;
    }
  }
  const id=action==="create"?Date.now()+"-"+randomUUID():process.argv.slice(3).find(x=>!x.startsWith("--"))??archives.at(-1);
  if(!pattern.test(id??""))throw Error("Archive unavailable");
  await loadKey(archives.length>0);
  if(action==="create")await create(id);
  if(action==="status"){
    const folder=join(base,id);
    phase="check parts and restore proof";
    const status=await inspectArchive(key,folder,id);
    console.log(JSON.stringify({id,archives:archives.length,...status}));
    if(!status.ready)process.exitCode=1;
  }else await verify(id);
}
try{ await run() }catch(e){
  if(e.stderr && action!=="verify-copy") {
    const reason=e.stderr.toString().split("\n").find(line=>line.includes("ERROR:"));
    if(reason)console.error(reason.split("ERROR:").pop().replace(/'[^']*'/g,"…").slice(0,110));
  }
  console.error("FAIL",phase,e.name,String(e.code??"").slice(0,24));
  process.exitCode=1;
}finally{
  storage.destroy();
  if(locked)await rm(join(base,".creating"),{recursive:true});
}
