import { performance } from "node:perf_hooks";
import { withTestCabinet } from "../../tests/helpers/n2-cabinet.mjs";
import { authenticate,base,browserForTest } from "../../tests/local.mjs";

const b=await browserForTest();
try {
  await withTestCabinet("directory-browser",async user=>{
    await user.inCabinet(async sql=>{
      await sql`insert into glow.cabinet_prefs(cabinet_id,key,value) values (${user.id},'cabinet-tier','pro') on conflict(cabinet_id,key) do update set value=excluded.value`;
      await sql`insert into glow.clients(name) select 'Учебный '||to_char(i,'FM00000') from generate_series(1,10000) i`;
    });
    const p=await b.newPage({baseURL:base.href,viewport:{width:1093,height:540},locale:"ru-RU"});
    p.setDefaultTimeout(8000);
    await authenticate(p,user,false);
    const network=await p.context().newCDPSession(p);
    await network.send("Network.enable");
    const input=p.getByLabel("Поиск клиента");
    const view=name=>p.locator(".cl-views").getByRole("button",{name});
    for(const slow of [false,true]){
      if(slow) await network.send("Network.emulateNetworkConditions",{offline:false,latency:180,downloadThroughput:200000,uploadThroughput:90000});
      await p.goto("/cabinet/clients?view=list",{waitUntil:"networkidle"});
      const series={};
      async function measure(name,action,selector,count){
        const start=performance.now();
        await action();
        await p.waitForFunction(([selector,count])=>document.querySelectorAll(selector).length===count,[selector,count]);
        await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
        (series[name]??=[]).push(Math.round(performance.now()-start));
      }
      for(let i=0;i<30;i++){
        await measure("search",()=>input.fill("Учебный 09999"),".cl-rows .cl-row",1);
        await measure("clear",()=>input.fill(""),".cl-rows .cl-row",50);
        await measure("next",()=>p.getByRole("button",{name:/^Показать ещё/}).click(),".cl-rows .cl-row",100);
        await measure("table",()=>view("Таблица").click(),".cl-table tbody tr",50);
        await measure("list",()=>view("Карточки").click(),".cl-rows .cl-row",50);
      }
      console.log(JSON.stringify({slow,series}));
    }
  });
}finally{await b.close()}
