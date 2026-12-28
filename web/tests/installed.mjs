import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { base, browserForTest, localTLS, authenticate, query } from "./local.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";
const shots=process.env.NATIVE_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const browser=await browserForTest();
const chrome=browser.browserType().name()==="chromium";
try {
 await withDemoCabinet("installed",async(user,id)=>{
  query(`insert into glow.cabinet_prefs(cabinet_id,key,value) values ('${id}','cabinet-tier','pro') on conflict(cabinet_id,key) do update set value=excluded.value`);
  for(const [w,h] of [[402,874],[440,956],[1728,1117]]){
    const phone=w<600;
    const ctx=await browser.newContext({baseURL:base.href,...localTLS(base),viewport:{width:w,height:h},
      locale:"ru-RU",timezoneId:"Asia/Tashkent",isMobile:phone,hasTouch:phone,deviceScaleFactor:phone?3:2,reducedMotion:"reduce"});
    try{
      const p=await ctx.newPage();
      p.setDefaultTimeout(12000);
      const errors=[];
      p.on("pageerror",e=>errors.push(e.name));
      const snap=async name=>{
        await p.waitForTimeout(280);
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+" "+w);
        if(shots)await p.screenshot({path:shots+"/"+name+"-"+w+".png",scale:"css"});
      };
      const cdp=chrome?await ctx.newCDPSession(p):null;
      if(cdp && phone){
        await cdp.send("Emulation.setEmulatedMedia",{features:[{name:"display-mode",value:"standalone"}]});
        await cdp.send("Emulation.setSafeAreaInsetsOverride",{insets:{top:59,bottom:34}});
      }
      await authenticate(p,user,false);
      await p.goto("/cabinet",{waitUntil:"networkidle"});
      await p.getByRole("region",{name:"Сводка дня"}).waitFor();
      await snap("today");
      const manifest=await p.locator('link[rel="manifest"]').getAttribute("href");
      const r=await p.request.get(manifest);
      assert.ok(r.ok());
      const data=await r.json();
      assert.equal(data.display,"standalone");
      assert.equal(data.start_url,"/cabinet");
      for(const icon of data.icons)assert.equal((await p.request.get(icon.src)).headers()["content-type"],"image/png");
      const appleIcon=await p.locator('link[rel="apple-touch-icon"]').first().getAttribute("href");
      assert.equal(appleIcon,"/gd-180.png");
      assert.equal((await p.request.get(appleIcon)).headers()["content-type"],"image/png");
      const week=p.getByRole("navigation",{name:"Неделя"});
      if(cdp&&phone){
        const box=await week.boundingBox();
        assert.ok(box.y>59);
        const y=box.y+box.height/2;
        for(const [type,x] of [["touchStart",w-58],["touchMove",w-130],["touchMove",65],["touchEnd",0]])
          await cdp.send("Input.dispatchTouchEvent",{type,touchPoints:x?[{x,y}]:[]});
        await p.waitForURL(u=>u.searchParams.has("day"));
        const day=query("select (glow.business_date()+7)::text");
        assert.equal(new URL(p.url()).searchParams.get("day"),day);
        await p.goto("/cabinet",{waitUntil:"networkidle"});
      }
      if(!phone){
        await p.keyboard.press("Alt+2");
        await p.waitForURL(u=>u.pathname==="/cabinet/clients");
        await p.getByRole("link",{name:"Новая запись",exact:true}).click();
      } else await p.getByRole("link",{name:"Записать клиента",exact:true}).first().tap();
      const sheet=p.getByRole("dialog",{name:"Записать клиента"});
      await sheet.waitFor();
      await snap("booking");
      await p.keyboard.press("Escape");
      await sheet.waitFor({state:"hidden"});
      await p.goto("/cabinet/analytics",{waitUntil:"networkidle"});
      const advisor=p.locator("#day-advisor");
      await advisor.waitFor();
      await advisor.scrollIntoViewIfNeeded();
      await snap("advisor");
      await p.goto("/cabinet/growth/import",{waitUntil:"networkidle"});
      const csv="Телефон;Имя;Город\n+998 90 000 10 10;Учебный импорт;Тест\n+998 90 000 10 10;Повтор;Тест";
      await p.locator('input[type=file]').setInputFiles({name:"study.csv",mimeType:"text/csv",buffer:Buffer.from(csv)});
      await p.getByRole("button",{name:"Предпросмотр"}).click();
      // The rows can render before React finishes the server transition.
      // Wait for the actual submit action, then verify the complete preview.
      const preview=p.getByRole("region",{name:"Предпросмотр списка",exact:true});
      await preview.getByText("Можно добавить: 1 из 2",{exact:true}).waitFor();
      const submit=p.getByRole("button",{name:"Добавить клиентов: 1",exact:true});
      await submit.waitFor({state:"visible"});
      assert.equal(await submit.count(),1);
      assert.ok(await submit.isEnabled());
      assert.equal(await preview.getByText("Дубль",{exact:true}).count(),1);
      await snap("import");
      if(chrome && w===402){
        await p.waitForFunction(()=>navigator.serviceWorker.controller!==null);
        await ctx.setOffline(true);
        const offline=await p.goto("/cabinet/clients");
        assert.equal(offline.status(),503);
        assert.equal(offline.headers()["cache-control"],"no-store");
        await p.getByText("Нет связи с сервером").waitFor();
        assert.deepEqual(await p.evaluate(()=>caches.keys()),[]);
        await snap("offline");
        await ctx.setOffline(false);
        await p.getByRole("link",{name:"Повторить переход"}).click();
        await p.locator(".cl-rows").first().waitFor();
        assert.equal(new URL(p.url()).pathname,"/cabinet/clients");
        // Chromium does not always apply display-mode through CDP.
        // Model the Home Screen signal independently of the safe-area check.
        await p.addInitScript(()=>Object.defineProperty(navigator,"standalone",{value:true}));
        await p.goto("/cabinet/settings",{waitUntil:"networkidle"});
        assert.equal(await p.getByText("Установить Glow Data",{exact:true}).count(),0);
        await p.goto("/cabinet");
        await week.waitFor();
      }
      assert.deepEqual(errors,[]);
      console.log("PASS",browser.browserType().name(),w,h);
    } finally {await ctx.close()}
  }
 });
}finally{await browser.close()}
