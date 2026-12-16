import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { base, browserForTest, localTLS, authenticate, query } from "./local.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";

const shots=process.env.NATIVE_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await browserForTest();
try {
  await withDemoCabinet("home-photos",async(user,id)=>{
    const client=query(`select id from glow.clients where cabinet_id='${id}' and name='Дилноза Юсупова'`);
    assert.match(client,/^[a-f0-9-]{36}$/);
    const ctx=await browser.newContext({baseURL:base.href,...localTLS(base),viewport:{width:402,height:874},
      hasTouch:true,isMobile:true,locale:"ru-RU",reducedMotion:"reduce",timezoneId:"Asia/Tashkent"});
    const page=await ctx.newPage();
    page.setDefaultTimeout(12000);
    const shot=async key=>{
      await page.waitForTimeout(300);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(shots)await page.screenshot({path:shots+"/"+key+"-"+page.viewportSize().width+".png",scale:"css"});
    };
    await authenticate(page,user,false);
    // Safari exposes this property when launched from the Home Screen.
    await page.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
    await page.goto("/cabinet/settings",{waitUntil:"networkidle"});
    assert.equal(await page.getByText("Установить Glow Data",{exact:true}).count(),0);
    await page.evaluate(()=>{
      Object.defineProperty(navigator,"onLine",{value:false,configurable:true});
      window.dispatchEvent(new Event("pageshow"));
    });
    const warning=page.getByText(/^Нет связи\. Перед повторной/);
    await warning.waitFor();
    await page.evaluate(()=>{delete navigator.onLine;window.dispatchEvent(new Event("pageshow"))});
    await warning.waitFor({state:"hidden"});
    let broken=true,blocked=0;
    await page.route(u=>u.pathname.startsWith("/api/records/photos/")&&!u.search,route=>broken?(blocked++,route.abort()):route.continue());
    await page.goto("/cabinet/clients/"+client+"#photos",{waitUntil:"networkidle"});
    await page.locator(".cl-ba:visible").first().scrollIntoViewIfNeeded();
    const retry=page.getByRole("button",{name:"Загрузить снова"});
    await retry.waitFor();
    assert.ok(blocked>0);
    assert.equal(await page.locator(".cl-ba-range:visible").count(),0);
    await shot("retry");
    broken=false;
    await retry.tap();
    const stage=page.locator(".cl-ba-stage:visible");
    await page.waitForFunction(()=>[...document.querySelectorAll(".cl-ba-stage img")].filter(i=>i.getClientRects().length && i.naturalWidth>0).length===2);
    for(const [name,value] of [["Только до","100"],["Только после","0"],["Поровну","50"]]){
      await page.getByRole("button",{name,exact:true}).tap();
      assert.equal(await stage.locator("input").inputValue(),value);
    }
    await stage.evaluate(e=>e.scrollIntoView({block:"center"}));
    await shot("photos");
    await page.getByRole("button",{name:"Рядом",exact:true}).tap();
    await page.locator(".cl-ba-side:visible").waitFor();
    await shot("side");
    const side = page.locator(".cl-ba-side:visible");
    const selected=()=>page.locator(".cl-ba-pick:visible [aria-pressed=true]").innerText();
    const first=await selected();
    const swipe=async (target,event="pointerup")=>{
      const opts={pointerType:"touch",pointerId:1,isPrimary:true,clientY:150};
      await side.dispatchEvent("pointerdown",{...opts,clientX:245});
      await side.dispatchEvent(event,{...opts,clientX:target});
    };
    await swipe(80,"pointercancel");
    assert.equal(await selected(),first);
    await swipe(235);
    assert.equal(await selected(),first);
    await swipe(80);
    await page.waitForFunction(day=>Array.from(document.querySelectorAll(".cl-ba-pick [aria-pressed=true]")).some(n=>n.getClientRects().length&&n.innerText!==day),first);
    assert.notEqual(await selected(),first);
    await swipe(335);
    await page.waitForFunction(day=>Array.from(document.querySelectorAll(".cl-ba-pick [aria-pressed=true]")).some(n=>n.getClientRects().length&&n.innerText===day),first);
    await page.setViewportSize({width:1728,height:1117});
    await page.getByRole("tab",{name:"Обзор"}).click();
    const hero=page.locator(".cl-photo-hero:visible");
    await hero.scrollIntoViewIfNeeded();
    await shot("overview");
    const stageBox=await hero.locator(".cl-ba-stage").boundingBox();
    const stepBox=await hero.locator(".cl-ba-steps").boundingBox();
    assert.ok(stepBox.y>=stageBox.y+stageBox.height-1);
    await ctx.close();
    console.log("PASS standalone hint, offline resume, photo failure, retry, both views");
  });
}finally{await browser.close()}
