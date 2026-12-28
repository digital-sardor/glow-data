import {median} from "./statistics.mjs";
// Только локальные сборки. Одинаковая учебная база, фиксированная задержка сети.
import assert from "node:assert/strict";
import {authenticate,base,browserForTest} from "../../tests/local.mjs";
import {withDemoCabinet} from "../../tests/helpers/n2-layout-fixture.mjs";

assert.equal(base.hostname,"127.0.0.1");
const rounds=Number(process.env.PERF_ROUNDS??3);
assert.ok(Number.isInteger(rounds)&&rounds>0&&rounds<=10);
await withDemoCabinet("navigation",async user=>{
  const browser=await browserForTest();
  try {
    for(const port of [process.env.PERF_BASELINE_PORT,base.port].filter(Boolean)){
      assert.match(port,/^\d+$/);
      const origin=new URL(base);
      origin.port=port;
      const p=await browser.newPage({baseURL:origin.href,viewport:{width:1093,height:540},locale:"ru-RU",reducedMotion:"reduce"});
      await authenticate(p,user,false);
      const cdp=await p.context().newCDPSession(p);
      await cdp.send("Network.enable");
      await cdp.send("Network.emulateNetworkConditions",{offline:false,latency:100,downloadThroughput:2000000,uploadThroughput:1000000});
      for(const [name,selector] of [["Клиенты",".cl-rows"],["Препараты",".st-root"],["Аналитика",".an-answers"]]){
        const samples=[];
        for(let i=0;i<=rounds;i++){
          await p.mouse.move(800,0);
          await p.goto("/cabinet",{waitUntil:"networkidle"});
          const link=p.getByRole("navigation",{name:"Кабинет"}).getByRole("link",{name,exact:true});
          await link.hover();
          await p.waitForTimeout(450);
          await p.evaluate(selector=>{
            document.addEventListener("click",()=>{
              const start=performance.now();
              const observer=new MutationObserver(()=>{
                if(!document.querySelector(selector)?.getClientRects().length)return;
                observer.disconnect();
                requestAnimationFrame(()=>{ window.__contentMs=Math.round(performance.now()-start); });
              });
              observer.observe(document.body,{subtree:true,childList:true,attributes:true});
            },{once:true,capture:true});
          },selector);
          await link.click();
          await p.waitForFunction(()=>window.__contentMs!==undefined);
          const elapsed=await p.evaluate(()=>window.__contentMs);
          if(i)samples.push(elapsed);
        }
        console.log(JSON.stringify({port,name,samples,median:median(samples)}));
      }
      await p.close();
    }
  } finally {await browser.close()}
});
