// Только синтетические данные из репозитория и две временные локальные базы.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID, createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { GetObjectCommand, PutObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { data } from "../scripts/demo-cabinet-data.mjs";
import { demoImage } from "./storage.mjs";
import { localStorage } from "../scripts/local-s3.mjs";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { maintenance } from "../scripts/admin-local.mjs";

assert.notEqual(process.env.DEMO_TARGET,"cloud");
assert.equal(process.env.PHOTO_ENDPOINT,"http://127.0.0.1:54332");
const local=localStorage();
const ids=new Map();
function id(key){
  if (!key) return null;
  if (!ids.has(key)) ids.set(key,randomUUID());
  return ids.get(key);
}
const cwd=fileURLToPath(new URL("../../",import.meta.url));
const digest=buffer=>createHash("sha256").update(buffer).digest("hex");
const docker=(cmd,args,input)=>execFileSync("docker",["compose","--env-file","infra/.env.local","-f","infra/compose.yaml","exec","-T","db",cmd,"-U","postgres",...args],
  {cwd,input,stdio:["pipe","pipe","pipe"],maxBuffer:64000000});
let stage="snapshot";
try {
  const people=data.clients.map(c=>id(c.id));
  const visits=data.visits.map(v=>[id(v.id),id(v.clientId),v.date]);
  const payments=data.payments.map(p=>[id(p.id),id(p.clientId),id(p.visitId),String(p.amount),p.date,p.type==="refund"?"refund":"receipt",null]);
  const charges=data.accruals.map(p=>[id(p.id),id(p.clientId),id(p.visitId),String(p.amount),p.date,null]);
  const [visit,person]=visits[0];
  const bytes=demoImage, size=bytes.length,type="image/png";
  const localKey=randomUUID();
  const cab=randomUUID(),other=randomUUID();
  stage="local";
  await isolatedPanel(async({database})=>{
    assert.match(database,/^aa_test_[a-f0-9]{32}$/);
    const db=maintenance(database);
    try {
      await db.begin(async sql=>{
        await sql`insert into glow.cabinets(id) values(${cab}),(${other})`;
        await sql`insert into glow.clients(id,cabinet_id,name)
          select id,${cab},'Учебный клиент '||n from unnest(${people}::uuid[]) with ordinality as x(id,n)`;
        await sql`insert into glow.visits(id,cabinet_id,client_id,visited_on)
          select (v->>0)::uuid,${cab},(v->>1)::uuid,(v->>2)::date from jsonb_array_elements(${sql.json(visits)}::jsonb) v`;
        await sql`insert into glow.payments(id,cabinet_id,client_id,visit_id,amount_sum,recorded_on,kind,reversal_of)
          select (v->>0)::uuid,${cab},(v->>1)::uuid,(v->>2)::uuid,(v->>3)::bigint,(v->>4)::date,v->>5,(v->>6)::uuid from jsonb_array_elements(${sql.json(payments)}::jsonb) v`;
        await sql`insert into glow.charges(id,cabinet_id,client_id,visit_id,amount_sum,recorded_on,reversal_of)
          select (v->>0)::uuid,${cab},(v->>1)::uuid,(v->>2)::uuid,(v->>3)::bigint,(v->>4)::date,(v->>5)::uuid from jsonb_array_elements(${sql.json(charges)}::jsonb) v`;
        await sql`insert into glow.photos(cabinet_id,client_id,visit_id,object_key,byte_size,content_type)
          values(${cab},${person},${visit},${localKey},${size},${type})`;
      });
    } finally {await db.end()}
    stage="restore";
    const started=Date.now();
    const dump=docker("pg_dump",["-Fc","-d",database]);
    const target="restore_"+randomUUID().replaceAll("-","");
    const root=maintenance();
    const address={Bucket:local.bucket,Key:localKey};
    let created=false,uploaded=false;
    try {
      await root.unsafe("create database "+target+" template template0");
      created=true;
      docker("pg_restore",["--exit-on-error","--single-transaction","-d",target],dump);
      await local.storage.send(new PutObjectCommand({...address,Body:bytes,ContentType:type}));
      uploaded=true;
      stage="verify";
      const restored=maintenance(target);
      try{
        const verify=id=>restored.begin(async sql=>{
          await sql`set local role glow_app`;
          await sql`select set_config('glow.cabinet_id',${id},true)`;
          return (await sql`select (select count(*)::int from glow.clients) clients,(select count(*)::int from glow.visits) visits,
            (select count(*)::int from glow.payments) payments,(select count(*)::int from glow.charges) charges,
            (select sum(amount_sum)::text from glow.charges) revenue,
            (select sum(case kind when 'receipt' then amount_sum else -amount_sum end)::text from glow.payments) cash,
            (select object_key from glow.photos f join glow.visits v on f.visit_id=v.id and f.client_id=v.client_id) photo`)[0];
        });
        const row=await verify(cab),hidden=await verify(other);
        assert.deepEqual([row.clients,row.visits,row.payments,row.charges],[people.length,visits.length,payments.length,charges.length]);
        assert.equal(BigInt(row.revenue),charges.reduce((n,r)=>n+BigInt(r[3]),0n));
        assert.equal(BigInt(row.cash),payments.reduce((n,r)=>n+(r[5]==="receipt"?1n:-1n)*BigInt(r[3]),0n));
        assert.equal(row.photo,localKey);
        assert.equal(hidden.clients+hidden.visits+hidden.payments+hidden.charges,0);
        assert.equal(hidden.photo,null);
        const back=await local.storage.send(new GetObjectCommand(address));
        assert.equal(digest(await back.Body.transformToByteArray()),digest(bytes));
        console.log(JSON.stringify({clients:row.clients,visits:row.visits,charges:row.charges,payments:row.payments,photosVerified:1,restoreAndCheckMs:Date.now()-started,totals:true,isolation:true}));
      }finally{await restored.end()}
    } finally{
      try{if(uploaded)await local.storage.send(new DeleteObjectCommand(address))}
      finally{try{if(created)await root.unsafe("drop database "+target)}finally{await root.end()}}
    }
  });
}catch(error){
  console.error("FAIL",stage,error.name,String(error.code??"").slice(0,18));
  process.exitCode=1;
}finally{local.storage.destroy()}
