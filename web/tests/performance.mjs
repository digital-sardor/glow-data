// Только локальная сборка. Один свежий кабинет на серию, без имён и URL в результатах.
import assert from "node:assert/strict";
import { authenticate,base,browserForTest,query } from "./local.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";

import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { seedBenchmarkCabinet } from "../scripts/benchmark-demo-cabinet.mjs";

const large=process.env.PERF_LARGE==="1";
const rounds=Number(process.env.PERF_ROUNDS??5);
assert(Number.isInteger(rounds)&&rounds>0&&rounds<=30);
async function measure(user,port){
  const origin=new URL(base);
  if(port) origin.port=port;

  const b=await browserForTest();
  try {
    const ctx=await b.newContext({baseURL:origin.href,viewport:{width:1093,height:540},deviceScaleFactor:1.25,locale:"ru-RU",timezoneId:"Asia/Tashkent"});
    await ctx.addInitScript(() => {
      const selector = {
        "/cabinet": ".agenda-toolbar",
        "/cabinet/clients": ".cl-row",
        "/cabinet/stock": ".st-card",
        "/cabinet/finances": ".kpi-block",
        "/cabinet/analytics": ".an-answers",
      }[location.pathname];
      if (!selector) return;
      const observer = new MutationObserver(() => {
        if (!document.querySelector(selector)?.getClientRects().length) return;
        window.__firstContent = Math.round(performance.now());
        observer.disconnect();
      });
      observer.observe(document,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden","class","style"]});
    });
    const p=await ctx.newPage();
    const errors=[];
    p.on("pageerror",e=>errors.push(e.name));
    p.setDefaultTimeout(15000);
    await authenticate(p,user,false);
    for(const [route,selector] of [["",".agenda-toolbar"],["clients",".cl-row"],["stock",".st-card"],["finances",".kpi-block"],["analytics",".an-answers"]]){
      const samples=[];
      for(let i=0;i<=rounds;i++){
        const r=await p.goto("/cabinet"+(route?"/"+route:""),{waitUntil:"domcontentloaded"});
        assert.equal(r.status(),200);
        await p.locator(selector).first().waitFor();
        const ready=await p.evaluate(()=>window.__firstContent);
        assert.ok(ready>0,route+" first content");
        await p.waitForLoadState("load");
        await p.evaluate(()=>document.fonts.ready);
        await p.waitForTimeout(250);
        const stats=await p.evaluate(()=>{
          const n=performance.getEntriesByType("navigation")[0];
          return {ttfb:Math.round(n.responseStart),bytes:n.decodedBodySize,nodes:document.getElementsByTagName("*").length};
        });
        if(route==="analytics"){
          const start=await p.evaluate(()=>performance.now());
          await p.getByRole("tab",{name:"Цены",exact:true}).click();
          await p.locator("#panel-prices .chart-stage svg").nth(1).waitFor();
          stats.prices=await p.evaluate(t=>Math.round(performance.now()-t),start);
        }
        if(i)samples.push({ready,...stats});
      }
      const median=Object.fromEntries(Object.keys(samples[0]).map(k=>[k,samples.map(s=>s[k]).sort((a,b)=>a-b)[Math.floor(rounds/2)]]));
      console.log(JSON.stringify({port:origin.port,route:route||"today",median,samples}));
      // Размер документа до сжатия, без ресурсов. Не сравниваем миллисекунды разных машин.
      if (large && !port) {
        const limits={today:230000,clients:180000,finances:310000,analytics:160000};
        if (limits[route]) assert.ok(median.bytes>0 && median.bytes<limits[route],route+" document bytes");
        if (route==="finances") assert.ok(median.nodes<1200,"Too many initial finance controls");
      }
    }
    assert.deepEqual(errors,[]);
  } finally {await b.close()}
}
async function benchmark(user,id){
  query(`insert into glow.cabinet_prefs(cabinet_id,key,value) values ('${id}','cabinet-tier','pro') on conflict(cabinet_id,key) do update set value=excluded.value`);
  const baseline=process.env.PERF_BASELINE_PORT;
  if (baseline) {
    assert.ok(/^\d+$/.test(baseline) && Number(baseline)>0 && Number(baseline)<65536);
    await measure(user,baseline);
  }
  await measure(user,null);
}
if(large) await withTestCabinet("perf-list",async user=>{
  await seedBenchmarkCabinet(user.inCabinet);
  await benchmark(user,user.id);
});
else await withDemoCabinet("performance",benchmark);
