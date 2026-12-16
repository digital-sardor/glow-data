import assert from "node:assert/strict";
import {authenticate,base,browserForTest,localTLS} from "./local.mjs";
import {withTestCabinet} from "./helpers/n2-cabinet.mjs";
import {withAdminBrowser} from "./n3-admin-browser-fixture.mjs";

const browser=await browserForTest();
const endpoint="/api/clients/choices?use=";
try{
  const anonymous=await browser.newPage({baseURL:base.href,...localTLS(base)});
  assert.equal((await anonymous.request.get(endpoint+"booking")).status(),404);
  await anonymous.close();
  await withTestCabinet("choices",async user=>{
    await user.inCabinet(sql=>sql`insert into glow.clients(name) select 'Тест выбора '||n from generate_series(1,180) n`);
    const page=await browser.newPage({baseURL:base.href,...localTLS(base),viewport:{width:1093,height:540},locale:"ru-RU",serviceWorkers:"block"});
    page.setDefaultTimeout(10000);
    await authenticate(page,user,false);
    const api=[];
    page.on("request",r=>{if(r.url().includes(endpoint))api.push(r.url())});
    const res=await page.goto("/cabinet",{waitUntil:"networkidle"});
    assert.ok(!(await res.text()).includes("Тест выбора 180"));
    assert.equal(api.length,0);
    await page.route("**/api/clients/choices?use=booking",route=>route.fulfill({status:503,body:""}),{times:1});
    await page.goto("/cabinet#quick-appointment");
    const sheet=page.getByRole("dialog",{name:"Записать клиента"});
    const retry=sheet.getByRole("button",{name:"Повторить"});
    await retry.waitFor();
    const field=sheet.getByRole("combobox",{name:"Клиент",exact:true});
    await field.fill("Тест выбора 180");
    assert.ok(await sheet.locator("button[type=submit]").isDisabled());
    await retry.click();
    await sheet.getByRole("option",{name:/Тест выбора 180/}).first().click();
    assert.equal(api.length,2);
    await page.keyboard.press("Escape");
    const personal=await page.request.get(endpoint+"finance");
    assert.match(personal.headers()["cache-control"],/no-store/);
    assert.equal((await personal.json()).length,180);
    await withTestCabinet("separate",async second=>{
      const other=await browser.newPage({baseURL:base.href,...localTLS(base)});
      await authenticate(other,second,false);
      for(const use of ["booking","finance"]){
        const response=await other.request.get(endpoint+use);
        assert.deepEqual(await response.json(),[]);
      }
      await other.close();
    });
    console.log("PASS private directory, retry, late result, separate accounts");
    await page.close();
  });
}finally{await browser.close()}

await withAdminBrowser(async({context})=>{
  for(const width of [1093,1728]){
    const ctx=await context(width);
    try{
      const page=await ctx.newPage();
      page.setDefaultTimeout(10000);
      await page.goto("/admin/cabinets",{waitUntil:"networkidle"});
      const toggle=page.getByRole("button",{name:"Плотные строки"});
      await toggle.click();
      await page.reload({waitUntil:"networkidle"});
      assert.equal(await toggle.getAttribute("aria-pressed"),"true");
      await page.keyboard.press("/");
      assert.ok(await page.locator(".dt-search input").evaluate(el=>el===document.activeElement));
      await page.keyboard.press("ArrowDown");
      const active=()=>page.evaluate(()=>[...document.querySelectorAll(".dt-link,.dt-card")].filter(el=>el.getClientRects().length).indexOf(document.activeElement));
      assert.equal(await active(),0);
      await page.keyboard.press("ArrowDown");
      assert.equal(await active(),1);
      await page.keyboard.press("ArrowUp");
      assert.equal(await active(),0);
      for(const path of ["","/billing","/sales","/product","/product?view=growth"]){
        const r=await page.goto("/admin"+path,{waitUntil:"networkidle"});
        assert.equal(r.status(),200);
        await page.locator(".adm-main h1").first().waitFor();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      }
      console.log("PASS owner keyboard, compact mode and reports",width);
    }finally{await ctx.close()}
  }
});
