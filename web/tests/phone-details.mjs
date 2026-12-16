import assert from "node:assert/strict";
import {webkit,chromium} from "playwright";
import {authenticate,base,localTLS,query} from "./local.mjs";
import {withLayoutCabinet} from "./helpers/n2-layout-fixture.mjs";

await withLayoutCabinet(async(user,id,ids)=>{
  query(`insert into glow.cabinet_prefs(cabinet_id,key,value) values ('${id}','cabinet-tier','pro') on conflict(cabinet_id,key) do update set value=excluded.value`);
  const count=()=>query(`select count(*) from glow.appointments where cabinet_id='${id}'`);
  const before=count();
  for(const [engine,width,height] of [[webkit,402,874],[webkit,440,956],[chromium,390,844]]){
    const b=await engine.launch(engine===chromium?{channel:"chrome"}:{});
    try{
      const p=await b.newPage({baseURL:base.href,...localTLS(base),viewport:{width,height},hasTouch:true,isMobile:true,
        reducedMotion:width===402?"reduce":"no-preference",locale:"ru-RU",timezoneId:"Asia/Tashkent"});
      const errors=[];
      p.on("pageerror",e=>errors.push(e.name));
      p.setDefaultTimeout(12000);
      await authenticate(p,user,false);
      const go=async path=>{await p.goto("/cabinet"+path,{waitUntil:"networkidle"})};
      await go("/appointments/"+ids.closed);
      const name=await p.locator("h1").first().innerText();
      const service=query(`select s.name from glow.visits v join glow.charges c on c.visit_id=v.id join glow.services s on s.id=c.service_id where v.appointment_id='${ids.closed}' and c.reversal_of is null limit 1`);
      await p.getByRole("link",{name:"Записать снова",exact:true}).tap();
      const sheet=p.getByRole("dialog",{name:"Записать клиента"});
      await sheet.waitFor();
      assert.ok((await sheet.locator(".combo-chosen").innerText()).includes(name));
      assert.equal(await sheet.locator("[name=service]").inputValue(),service);
      const minutes=await sheet.locator(".booking-duration .chip").allTextContents();
      const options=minutes.slice(0,-1).map(Number);
      assert.equal(minutes.at(-1),"Своя");
      assert.deepEqual(options,[...options].sort((a,b)=>a-b));
      assert.ok(await sheet.locator(".booking-duration .chip").evaluateAll(buttons=>buttons.every(b=>b.clientWidth+1>=b.scrollWidth && b.getBoundingClientRect().width>=44)));
      assert.equal(await sheet.locator('[name="price"],[name="received"],[name="discount"],[name="batch"]').count(),0);
      if(engine===chromium){
        const cdp=await p.context().newCDPSession(p);
        await p.waitForTimeout(350);
        const r=await sheet.locator(".sheet-head").boundingBox();
        async function drag(dx,dy){
          for(const [type,part] of [["touchStart",0],["touchMove",.25],["touchMove",.75],["touchMove",1],["touchEnd",0]]){
            await cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x:r.x+75+part*dx,y:r.y+10+part*dy}]});
          }
          await p.waitForTimeout(350);
        }
        await drag(185,77);assert.ok(await sheet.isVisible());
        await drag(0,18);assert.ok(await sheet.isVisible());
        await drag(0,310);
      }else await sheet.getByRole("button",{name:"Закрыть",exact:true}).tap();
      await sheet.waitFor({state:"hidden"});
      await p.waitForURL(u=>!u.searchParams.has("repeat")&&!u.searchParams.has("client"));
      assert.equal(count(),before);
      console.log("PASS",width,"repeat, close, no submission");
      await go("/finances");
      const compare=p.locator("#period-amounts");
      await compare.locator("summary").tap();
      const pairs=compare.getByRole("region").locator(":scope > div");
      assert.equal(await pairs.count(),6);
      const cash=await p.getByTestId("cash").first().textContent();
      assert.ok((await pairs.nth(1).innerText()).replace(/\s/g,"").includes(cash.replace(/\s/g,"")));
      await go("/stock");
      const search=p.getByLabel("Поиск по препаратам");
      await search.fill("нет такой партии");
      const low=p.getByTestId("stock-tile-low");
      await low.getByRole("button").tap();
      await p.waitForFunction(()=>document.querySelector(".st-root .cl-search input").value==="");
      await p.locator('.st-root [data-seg="low"][aria-pressed="true"]').waitFor();
      assert.equal(await low.locator("b").innerText(),await p.locator('.st-root [data-seg="low"] .count').innerText());
      await go("/analytics");
      const charts=p.locator(".month-inspector");
      await charts.scrollIntoViewIfNeeded();
      const values=charts.locator(".month-value");
      const initial=await values.allTextContents();
      await charts.getByRole("button",{name:"Предыдущий месяц на графиках"}).tap();
      assert.notDeepEqual(await values.allTextContents(),initial);
      await charts.locator(".chart").first().locator(".chart-bar").nth(2).tap();
      await p.waitForFunction(()=>[...document.querySelectorAll(".month-inspector .chart")].every(c=>c.querySelectorAll(".chart-bar")[2]?.hasAttribute("data-month-picked")));
      assert.equal(await charts.locator("[data-month-picked]").count(),2);
      const numbers=(await values.allTextContents()).map(t=>t.replace(/\D/g,""));
      await p.locator("#panel-months").getByRole("button",{name:"Таблица",exact:true}).tap();
      const cells=await p.locator("#panel-months tr[data-month]").nth(2).locator("td").allTextContents();
      for(const n of numbers)assert.ok(cells.some(t=>t.replace(/\D/g,"")===n));
      if(width===390){
        const state=()=>query(`select (select count(*) from glow.clients where cabinet_id='${id}'),(select count(*) from glow.payments where cabinet_id='${id}'),(select count(*) from glow.stock_movements where cabinet_id='${id}')`);
        const unchanged=state();
        await go("/appointments/"+ids.closed);
        await p.getByRole("link",{name:"Записать снова",exact:true}).tap();
        await sheet.waitFor();
        await sheet.getByRole("button",{name:"Записать",exact:true}).tap();
        await p.waitForURL(url=>url.searchParams.has("booked"));
        assert.equal(Number(count()),Number(before)+1);
        assert.equal(unchanged,state());
        console.log("PASS confirmed single appointment, no new client, payment or stock entry");
      }
      assert.deepEqual(errors,[]);
      console.log("PASS",width,"stock search, synchronized chart and table");
    }finally{await b.close()}
  }
});
