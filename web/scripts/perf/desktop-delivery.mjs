// A/B on the same synthetic cabinet. Measures navigation and the cost deferred to opening the picker.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {authenticate,base,query} from "../../tests/local.mjs";
import {withTestCabinet} from "../../tests/helpers/n2-cabinet.mjs";
import {seedBenchmarkCabinet} from "../benchmark-demo-cabinet.mjs";
const baseline=process.env.PERF_BASELINE_PORT;
const rounds=Number(process.env.PERF_ROUNDS??5);
assert.ok(rounds>=3&&rounds<=15&&Number.isInteger(rounds));
if(baseline)assert.ok(/^\d+$/.test(baseline)&&Number(baseline)>0&&Number(baseline)<65536);
const median=nums=>nums.slice().sort((a,b)=>a-b)[Math.floor(nums.length/2)];
const browser=await chromium.launch({channel:"chrome"});
try{
 await withTestCabinet("delivery", async user=>{
  await seedBenchmarkCabinet(user.inCabinet);
  query(`insert into glow.cabinet_prefs(cabinet_id,key,value) values ('${user.id}','cabinet-tier','pro') on conflict(cabinet_id,key) do update set value=excluded.value`);
  const cases=[];
  for(const port of [...new Set([baseline,base.port].filter(Boolean))]){
    const origin=new URL(base);origin.port=port;
    const ctx=await browser.newContext({baseURL:origin.href,serviceWorkers:"block",viewport:{width:1093,height:540},deviceScaleFactor:1.25,locale:"ru-RU"});
    const p=await ctx.newPage();
    await authenticate(p,user,false);
    const cdp=await ctx.newCDPSession(p);
    await cdp.send("Network.enable");
    await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:100,downloadThroughput:250000,uploadThroughput:100000});
    cases.push({port,p,ctx});
  }
  for(const route of ["today","finance"]){
    const samples=new Map(cases.map(c=>[c.port,[]]));
    for(let i=0;i<=rounds;i++)for(const {p,port} of i%2?[...cases].reverse():cases){
      await p.goto(route==="today"?"/cabinet":"/cabinet/finances",{waitUntil:"load"});
      const nav=await p.evaluate(()=>{
        const n=performance.getEntriesByType("navigation")[0];
        return {transfer:n.encodedBodySize,document:Math.round(n.responseEnd),dom:Math.round(n.domContentLoadedEventEnd)};
      });
      const trigger=route==="today"?p.getByRole("link",{name:"Записать клиента",exact:true}).first():p.getByRole("button",{name:/^По клиенту/});
      await trigger.waitFor();
      await p.waitForTimeout(300);
      const t=await p.evaluate(()=>performance.now());
      await trigger.click();
      const field=p.getByRole("dialog").getByRole(route==="today"?"combobox":"searchbox").first();
      await field.waitFor();
      const picker=await p.evaluate(start=>Math.round(performance.now()-start),t);
      // Measure the actual DOM update, not the delay of Playwright polling.
      if(await field.inputValue())await field.fill("");
      await field.evaluate(input=>{
        const list=input.closest('[role="dialog"]');
        const observer=new MutationObserver(()=>{
          if([...list.querySelectorAll('[role=option],button[aria-pressed]')].some(n=>n.textContent.includes("Учебный клиент 2000"))){
            window.__hit=performance.now();observer.disconnect();
          }
        });
        window.__hit=null;
        observer.observe(list,{childList:true,subtree:true,characterData:true});
      });
      await field.fill("Учебный клиент 2000");
      await p.getByRole("dialog").getByText("Учебный клиент 2000",{exact:false}).first().waitFor();
      const match=await p.evaluate(start=>Math.round(window.__hit-start),t);
      assert.ok(match>=0);
      const directory=await p.evaluate(()=>performance.getEntriesByType("resource").find(r=>r.name.includes("/api/clients/choices"))?.encodedBodySize??0);
      await field.fill("");
      await p.keyboard.press("Escape");
      await p.getByRole("dialog").first().waitFor({state:"hidden"});
      if(i)samples.get(port).push({...nav,picker,match,directory});
    }
    for(const [port,list] of samples){
      const metrics=Object.fromEntries(Object.keys(list[0]).map(key=>[key,median(list.map(l=>l[key]))]));
      console.log(JSON.stringify({port,route,rounds,metrics}));
    }
  }
  for(const c of cases)await c.ctx.close();
 });
}finally{await browser.close()}
