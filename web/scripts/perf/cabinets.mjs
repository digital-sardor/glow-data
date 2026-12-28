import {median} from "./statistics.mjs";
// Только локально. Проверяем доступ, содержимое и время нескольких волн чтения.
// Фикстуры создаём по очереди, одновременные запросы начинаются после входа.
import assert from "node:assert/strict";
import { authenticate,base,browserForTest,mobileContext } from "../../tests/local.mjs";
import { withTestCabinet } from "../../tests/helpers/n2-cabinet.mjs";

assert.ok(["127.0.0.1","localhost"].includes(base.hostname));
import { randomUUID } from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { demoImage, storage, removeObject } from "../../tests/storage.mjs";

assert.notEqual(process.env.DEMO_TARGET,"cloud");
const size=Number(process.env.CABINET_COUNT ?? 20);
assert.ok([20,50].includes(size));
const mixed=process.env.MIXED==="1";
const rounds=Number(process.env.CABINET_ROUNDS??1);
assert.ok(Number.isInteger(rounds)&&rounds>=1&&rounds<=100);
const sessions=[];
const timings=[];
const browser=await browserForTest();
async function wave(offset) {
  const started=performance.now();
  const results=await Promise.allSettled(sessions.map(async session=>{
    const t=performance.now();
    const response=await session.ctx.request.post("/api/clients/page",{
      data:{key:"",offset,revision:session.revision},timeout:15000,
    });
    try {
      assert.equal(response.status(),200);
      const result=await response.json();
      timings.push(Math.round(performance.now()-t));
      assert.equal(result.append,offset>0);
      assert.equal(result.total,175);
      assert.equal(result.rows.length,50);
      assert.equal(result.contacts.length,0);
      session.revision=result.revision;
      for(const row of result.rows) {
        assert.ok(row[1].startsWith(session.prefix));
        assert.ok(!session.seen.has(row[0]));
        session.seen.add(row[0]);
      }
    } finally { await response.dispose(); }
  }));
  const failed=results.filter(r=>r.status==="rejected");
  console.log({offset,requests:sessions.length,wallMs:Math.round(performance.now()-started),failures:failed.length});
  if(failed.length)throw failed[0].reason;
}
async function mixedWave(){
  const start=performance.now();
  const results=await Promise.allSettled(sessions.map(async({index,ctx,page,prefix,photo,user})=>{
    if(index%5===0){
      await page.getByRole("button",{name:"Записать",exact:true}).click();
      await page.waitForURL(url=>url.searchParams.has("booked"));
      const [{n}]=await user.inCabinet(sql=>sql`select count(*)::int n from glow.appointments`);
      assert.equal(n,1);
    } else if (index%5===1){
      const r=await ctx.request.get("/api/records/photos/"+photo);
      assert.equal(r.status(),200);
      assert.deepEqual(await r.body(),demoImage);
      await r.dispose();
    } else {
      const r=await ctx.request.post("/api/clients/page",{data:{key:"q=001"}});
      assert.equal(r.status(),200);
      const result=await r.json();
      assert.equal(result.total,1);
      assert.equal(result.rows[0][1],prefix+"001");
      await r.dispose();
    }
  }));
  const failed=results.filter(r=>r.status==="rejected");
  console.log({size,bookings:size/5,photos:size/5,search:size*3/5,ms:Math.round(performance.now()-start),errors:failed.length});
  if(failed.length)throw failed[0].reason;
}
async function prepare(index) {
  if(index===size) {
    const start=performance.now();
    for(let cycle=0;cycle<rounds;cycle++){
      const at=performance.now();
      for(const session of sessions){session.seen.clear();session.revision=undefined;}
      const from=timings.length;
      for(const offset of [0,50,100])await wave(offset);
      const batch=timings.slice(from).sort((a,b)=>a-b);
      if(rounds>1)console.log(JSON.stringify({cycle:cycle+1,requests:batch.length,
        p95:batch[Math.ceil(.95*batch.length)-1],duration:Math.round(performance.now()-at)}));
      if(cycle+1<rounds)await new Promise(done=>setTimeout(done,Math.max(0,3000-(performance.now()-at))));
    }
    if(mixed)await mixedWave();
    console.log("Нагрузка, мс",Math.round(performance.now()-start));
    return;
  }
  await withTestCabinet("concurrent-"+index,async user=>{
    const prefix="Учебная группа "+String(index).padStart(2,"0")+" / ";
    await user.inCabinet(sql=>sql`insert into glow.clients(name)
      select ${prefix}::text||to_char(n,'FM000') from generate_series(1,175) n`);
    const object=randomUUID(),photo=randomUUID();
    const ctx=await mobileContext(browser);
    try{
      const page=await ctx.newPage();
      await authenticate(page,user,false);
      if(mixed && index%5===0){
        await page.getByRole("link",{name:"Записать клиента",exact:true}).first().click();
        await page.getByLabel("Клиент",{exact:true}).fill("Учебная запись");
        await page.getByLabel("Время записи").fill("13:00");
      } else {
        await page.close();
        if(mixed && index%5===1){
          await user.inCabinet(sql=>sql`insert into glow.photos(id,client_id,object_key)
            select ${photo},id,${object} from glow.clients limit 1`);
          await storage.send(new PutObjectCommand({Bucket:"demo-photos",Key:object,Body:demoImage,ContentType:"image/png"}));
        }
      }
      sessions.push({ctx,page,user,index,photo,prefix,seen:new Set()});
      await prepare(index+1);
    } finally { await ctx.close(); if(mixed && index%5===1)await removeObject(object); }
  });
}
try{
  await prepare(0);
  timings.sort((a,b)=>a-b);
  assert.equal(timings.length,size*3*rounds);
  console.log({requests:timings.length,medianMs:median(timings),p95Ms:timings[Math.ceil(timings.length*.95)-1],maxMs:timings.at(-1)});
}finally{storage.destroy();await browser.close()}
