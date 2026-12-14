// Только локально. Проверяем доступ, содержимое и время нескольких волн чтения.
// Фикстуры создаём по очереди, одновременные запросы начинаются после входа.
import assert from "node:assert/strict";
import { authenticate,base,browserForTest,mobileContext } from "../../tests/local.mjs";
import { withTestCabinet } from "../../tests/helpers/n2-cabinet.mjs";

assert.ok(["127.0.0.1","localhost"].includes(base.hostname));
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
async function prepare(index) {
  if(index===20) {
    for(const offset of [0,50,100])await wave(offset);
    return;
  }
  await withTestCabinet("concurrent-"+index,async user=>{
    const prefix="Учебная группа "+String(index).padStart(2,"0")+" / ";
    await user.inCabinet(sql=>sql`insert into glow.clients(name)
      select ${prefix}::text||to_char(n,'FM000') from generate_series(1,175) n`);
    const ctx=await mobileContext(browser);
    try{
      const page=await ctx.newPage();
      await authenticate(page,user,false);
      await page.close();
      sessions.push({ctx,prefix,seen:new Set()});
      await prepare(index+1);
    } finally { await ctx.close(); }
  });
}
try{
  await prepare(0);
  timings.sort((a,b)=>a-b);
  assert.equal(timings.length,60);
  console.log({requests:timings.length,medianMs:timings[29],p95Ms:timings[56],maxMs:timings[59]});
}finally{await browser.close()}
