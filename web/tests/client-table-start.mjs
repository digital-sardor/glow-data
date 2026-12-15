import { localTLS } from "./local.mjs";
import assert from "node:assert/strict";
import { authenticate, base, browserForTest, query } from "./local.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";

await withDemoCabinet("table-start", async (user,id) => {
  query(`insert into glow.cabinet_prefs (cabinet_id,key,value) values ('${id}','cabinet-tier','pro')
    on conflict(cabinet_id,key) do update set value=excluded.value`);
  const browser = await browserForTest();
  try {
    const ctx = await browser.newContext({ baseURL:base.href, ...localTLS(base), viewport:{width:1440,height:900},locale:"ru-RU" });
    const login=await ctx.newPage();
    await authenticate(login,user,false);
    await login.waitForLoadState("networkidle");
    const p=await ctx.newPage();
    const problems=[];
    p.on("pageerror",err=>problems.push(err.name));
    const start=Date.now();
    const table="/cabinet/clients?view=table&dense=1&cols=visits,revenue";
    await p.route("**/_next/static/**/*.js*",async route=>{
      await new Promise(resolve=>setTimeout(resolve,Math.max(0,start+1600-Date.now())));
      await route.continue().catch(()=>{});
    });
    const response=await p.goto(table,{waitUntil:"commit"});
    assert.equal(response?.status(),200);
    assert.equal(new URL(response.url()).pathname,"/cabinet/clients");
    const button=p.locator(".cl-table thead").getByRole("button",{name:"Визитов",exact:true});
    const visits=p.locator(".cl-table thead th").filter({has: p.getByRole("button",{name:"Визитов",exact:true})});
    try {
      await button.waitFor();
    } catch(error) {
      console.error("table diagnostics",problems,await p.evaluate(()=>({
        clients:location.pathname==="/cabinet/clients",width:innerWidth,
        table:document.querySelectorAll(".cl-table").length,
        visible:!!document.querySelector(".cl-table")?.getClientRects().length,
        headers:document.querySelectorAll(".cl-sort-form button").length,
        rows:document.querySelectorAll(".cl-row").length,alert:!!document.querySelector("[role=alert]")
      })));
      throw error;
    }
    const sizes = await p.locator(".cl-sort-form button").evaluateAll(elements =>
      elements.map(element => element.getBoundingClientRect().height));
    assert.ok(sizes.length > 0 && sizes.every(h => h >= 32), "Заголовки таблицы сохраняют область нажатия");
    const elapsed=Date.now()-start;
    await button.click();
    await p.waitForURL(url=>url.searchParams.get("sort")==="visits",{timeout:8000});
    await visits.and(p.locator('th[aria-sort="descending"]')).waitFor({timeout:8000});
    console.log("Первое нажатие через",elapsed,"мс, порядок",await visits.getAttribute("aria-sort"));
    assert.equal(await visits.getAttribute("aria-sort"),"descending");
    const params=new URL(p.url()).searchParams;
    assert.equal(params.get("sort"),"visits");
    assert.equal(params.get("cols"),"visits,revenue");
    assert.equal(params.get("dense"),"1");
    await button.click();
    await p.locator('th[aria-sort="ascending"]').getByText("Визитов").waitFor();
    console.log("PASS Первое нажатие до загрузки скриптов, повтор и сохранение настроек таблицы");
    for (const [path,group,choice,ready,view,param] of [
      ["/cabinet/stock?view=expiry","Вид склада","Движения",".st-moves","moves",null],
      ["/cabinet/clients?view=list&dense=1","Вид списка","Таблица",".cl-table","table","dense"]
    ]) {
      const early=await ctx.newPage();
      const started=Date.now();
      await early.route("**/_next/static/**/*.js*",async route=>{
        await new Promise(resolve=>setTimeout(resolve,Math.max(0,started+1600-Date.now())));
        await route.continue().catch(()=>{});
      });
      await early.goto(path,{waitUntil:"commit"});
      await early.getByRole("group",{name:group,exact:true}).getByRole("button",{name:choice,exact:true}).click({timeout:10000});
      await early.waitForURL(url=>url.searchParams.get("view")===view,{timeout:10000});
      await early.locator(ready).first().waitFor({timeout:10000});
      if(param) assert.equal(new URL(early.url()).searchParams.get(param),"1");
      await early.close();
      console.log("PASS Первый переход",group,choice);
    }
    for (const [width,height] of [[1093,540],[390,750]]) {
      const analytics=await ctx.newPage();
      await analytics.setViewportSize({width,height});
      const beganReport=Date.now();
      await analytics.route("**/_next/static/**/*.js*",async route=>{
        await new Promise(resolve=>setTimeout(resolve,Math.max(0,beganReport+1600-Date.now())));
        await route.continue().catch(()=>{});
      });
      await analytics.goto("/cabinet/analytics",{waitUntil:"commit"});
      await analytics.getByRole("tab",{name:"Цены",exact:true}).click({timeout:10000});
      await analytics.locator("#panel-prices").waitFor({timeout:8000});
      assert.equal(new URL(analytics.url()).hash,"#prices");
      const prices=analytics.locator("#panel-prices");
      const charts=prices.locator(".chart-stage svg[role=img]");
      await charts.nth(1).waitFor({timeout:8000});
      assert.equal(await charts.count(),2);
      await prices.getByRole("button",{name:"Таблица",exact:true}).click();
      await prices.locator("table").first().waitFor();
      await prices.getByRole("button",{name:"График",exact:true}).click();
      await charts.nth(1).waitFor();
      await analytics.getByRole("tab",{name:"Цены",exact:true}).press("ArrowRight");
      await analytics.locator("#panel-month-part").waitFor({timeout:8000});
      await analytics.getByRole("tab",{name:"Дни месяца",exact:true}).press("ArrowLeft");
      await charts.nth(1).waitFor();
      await analytics.close();
    }
    console.log("PASS Ранний переход к ценам и стрелки вкладок");
    for (const [name, dialog] of [["Профиль и настройки","Профиль"],["Поиск по кабинету","Поиск по кабинету"]]) {
      const cold=await ctx.newPage();
      const began=Date.now();
      await cold.route("**/_next/static/**/*.js*",async route=>{
        await new Promise(resolve=>setTimeout(resolve,Math.max(0,began+1600-Date.now())));
        await route.continue().catch(()=>{});
      });
      await cold.goto("/cabinet/settings",{waitUntil:"commit"});
      await cold.getByRole("button",{name,exact:true}).first().click({timeout:8000});
      await cold.getByRole("dialog",{name:dialog,exact:true}).waitFor({timeout:8000});
      await cold.keyboard.press("Escape");
      await cold.close();
      console.log("PASS Первое нажатие",name);
    }
  } finally { await browser.close(); }
});
