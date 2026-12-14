// Локальная репетиция. Не читает рабочие кабинеты, не сохраняет дамп на диске.
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from "@aws-sdk/client-s3";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { maintenance } from "../scripts/admin-local.mjs";
import { storage, demoImage } from "./storage.mjs";

assert.notEqual(process.env.DEMO_TARGET,"cloud");
assert.equal(process.env.PHOTO_ENDPOINT,"http://127.0.0.1:54332");
const object = { Bucket:"demo-photos", Key:randomUUID() };
const cwd=fileURLToPath(new URL("../../",import.meta.url));
const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
const compose=["compose","--env-file","infra/.env.local","-f","infra/compose.yaml","exec","-T","db"];
function run(cmd,args,input) {
  return execFileSync("docker",[...compose,cmd,"-U","postgres",...args],{cwd,input,stdio:["pipe","pipe","pipe"],maxBuffer:32000000});
}
const read=async()=>Buffer.from(await (await storage.send(new GetObjectCommand(object))).Body.transformToByteArray());
const put=bytes=>storage.send(new PutObjectCommand({...object,Body:bytes,ContentType:"image/png"}));
const remove=()=>storage.send(new DeleteObjectCommand(object));

await isolatedPanel(async({database,fixture})=>{
  assert.match(database,/^aa_test_[a-f0-9]{32}$/);
  const cabinet=randomUUID(),other=randomUUID(),client=randomUUID(),visit=randomUUID();
  fixture(`insert into glow.cabinets(id) values ('${cabinet}'),('${other}');
    insert into glow.clients(id,cabinet_id,name) values ('${client}','${cabinet}','Учебная запись');
    insert into glow.visits(id,cabinet_id,client_id,visited_on) values ('${visit}','${cabinet}','${client}',glow.business_date());
    insert into glow.payments(cabinet_id,client_id,amount_sum,visit_id) values ('${cabinet}','${client}',1000000,'${visit}');
    insert into glow.photos(cabinet_id,client_id,visit_id,object_key,content_type,byte_size)
      values ('${cabinet}','${client}','${visit}','${object.Key}','image/png',${demoImage.length});`);
  const root=maintenance();
  const target="restore_test_"+randomUUID().replaceAll("-","");
  let created=false,uploaded=false;
  try {
    await put(demoImage);
    uploaded=true;
    const image=await read();
    assert.equal(hash(image),hash(demoImage));
    const backup=run("pg_dump",["-Fc","-d",database]);
    await remove();
    await assert.rejects(read, e=>e.$metadata?.httpStatusCode===404);
    await root.unsafe("create database "+target+" template template0");
    created=true;
    run("pg_restore",["--exit-on-error","--single-transaction","-d",target],backup);
    const db=maintenance(target);
    try {
      const verify=id=>db.begin(async sql=>{
        await sql`set local role glow_app`;
        await sql`select set_config('glow.cabinet_id',${id},true)`;
        return sql`select c.name,p.amount_sum::text as amount,f.object_key as key
          from glow.clients c join glow.visits v on v.client_id=c.id
          join glow.payments p on p.visit_id=v.id join glow.photos f on f.visit_id=v.id`;
      });
      const result=await verify(cabinet);
      assert.equal(result.length,1);
      assert.equal(result[0].name,"Учебная запись");
      assert.equal(result[0].amount,"1000000");
      assert.equal(result[0].key,object.Key);
      assert.equal((await verify(other)).length,0);
      await put(image);
      assert.equal(hash(await read()),hash(demoImage));
      console.log("PASS DB, payment, photo SHA-256 and cabinet isolation after restore");
    } finally {await db.end()}
  } finally {
    try {if(uploaded) await remove()} finally {
      try {if(created)await root.unsafe("drop database "+target)} finally {await root.end();storage.destroy()}
    }
  }
});
