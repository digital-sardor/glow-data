import assert from "node:assert/strict";
import {authenticate,base,browserForTest} from "../../tests/local.mjs";
import {withDemoCabinet} from "../../tests/helpers/n2-layout-fixture.mjs";

await withDemoCabinet("repeated-nav",async user=>{
 const b=await browserForTest();
 try{
  const p=await b.newPage({baseURL:base.href,viewport:{width:1728,height:1117},locale:"ru-RU",reducedMotion:"reduce"});
  const cdp=await p.context().newCDPSession(p);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.name));
  await authenticate(p,user,false);
  await cdp.send("Performance.enable");
  const samples=[];
  for(let i=0;i<8;i++){
    for(const [name,selector] of [["Клиенты",".cl-rows"],["Препараты",".st-root"],["Финансы",".kpi-block"],["Аналитика",".an-answers"],["Сегодня",".agenda-toolbar"]]){
      const nav=p.getByRole("navigation",{name:"Кабинет"});
      await nav.getByRole("link",{name,exact:true}).click();
      await p.locator(selector).first().waitFor({timeout:12000});
    }
    await p.waitForTimeout(450);
    await cdp.send("HeapProfiler.collectGarbage");
    const {metrics}=await cdp.send("Performance.getMetrics");
    const read=name=>metrics.find(m=>m.name===name).value;
    const sample={cycle:i+1,heapMB:Math.round(read("JSHeapUsedSize")/1048576*10)/10,nodes:read("Nodes"),listeners:read("JSEventListeners")};
    samples.push(sample);
    console.log(JSON.stringify(sample));
  }
  assert.deepEqual(errors,[]);
  const warm=samples[3],end=samples.at(-1);
  assert.ok(end.heapMB<warm.heapMB*1.5+5,"Сильный рост памяти после прогрева");
  assert.ok(end.listeners<warm.listeners*1.5+50,"Рост числа обработчиков");
 } finally{await b.close()}
});
