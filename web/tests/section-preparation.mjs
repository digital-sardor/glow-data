import assert from "node:assert/strict";
import { authenticate, base, browserForTest, localTLS } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";

const browser = await browserForTest();
try {
  await withTestCabinet("prepare", async user => {
    const ctx = await browser.newContext({baseURL:base.href,...localTLS(base),isMobile:true,hasTouch:true,viewport:{width:402,height:874}});
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    const routes = [];
    const blocked = [];
    p.on("request", req=>{
      const url=new URL(req.url());
      if(url.searchParams.has("_rsc"))routes.push(url.pathname);
      if(url.pathname.startsWith("/api/records/photos/"))blocked.push("photo");
    });
    await authenticate(p,user,false);
    await p.waitForLoadState("networkidle");
    await p.waitForTimeout(3200);
    const expected=["/cabinet/analytics","/cabinet/clients","/cabinet/stock"];
    assert.deepEqual([...new Set(routes)].sort(),expected);
    assert.deepEqual(blocked,[]);
    const before=routes.filter(x=>x==="/cabinet/clients").length;
    await p.locator('.nav a[href="/cabinet/clients"]').tap();
    await p.waitForURL("**/cabinet/clients");
    await p.getByRole("heading",{name:"Клиенты",exact:true}).waitFor();
    assert.equal(routes.filter(x=>x==="/cabinet/clients").length,before,"Клик не дублирует готовый запрос");
    await p.goto("/cabinet",{waitUntil:"domcontentloaded"});
    await p.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
    routes.length=0;
    await p.getByRole("link",{name:"Записать клиента",exact:true}).first().tap();
    await p.getByRole("dialog",{name:"Записать клиента"}).waitFor();
    await p.waitForTimeout(2600);
    assert.deepEqual(routes,[],"В открытой форме нет фоновых переходов");
    await p.keyboard.press("Escape");
    await p.addInitScript(()=>Object.defineProperty(navigator,"connection",{configurable:true,value:{saveData:true}}));
    routes.length=0;
    await p.goto("/cabinet",{waitUntil:"networkidle"});
    await p.waitForTimeout(3200);
    assert.deepEqual(routes,[],"Экономия трафика");
    await ctx.close();
    console.log("PASS read-only prefetch allowlist, reuse and saveData");
  });
} finally {await browser.close()}
