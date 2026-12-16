import { localTLS } from "./local.mjs";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { authenticate, base, browserForTest } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";

const shots=process.env.PICKER_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
await withTestCabinet("picker",async user=>{
  await user.inCabinet(async sql=>{
    await sql`insert into glow.clients(name) select 'Учебный клиент '||n from generate_series(1,110) n`;
    await sql`insert into glow.clients(name,phone) values ('Севара Учебная','900000011'),('Севара Учебная','900000012')`;
    await sql`insert into glow.payments(client_id,recorded_on,amount_sum,method,request_key)
      select id,glow.business_date(),500000,'cash',gen_random_uuid() from glow.clients where phone='900000011'`;
  });
  const b=await browserForTest();
  try {
    for(const [width,height] of [[1093,540],[390,750],[320,610]]){
      const p=await b.newPage({baseURL:base.href, ...localTLS(base),viewport:{width,height},isMobile:width<500,hasTouch:width<500,locale:"ru-RU"});
      p.setDefaultTimeout(12000);
      const activate=el=>width<500?el.tap():el.click();
      const capture=async name=>{
        await p.waitForTimeout(350);
        if(shots)await p.screenshot({path:shots+"/"+name+"-"+width+".png"});
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      };
      await authenticate(p,user,false);
      await p.goto("/cabinet/finances",{waitUntil:"networkidle"});
      const filter=p.getByRole("button",{name:/^По клиенту/});
      await activate(filter);
      const sheet=p.getByRole("dialog",{name:"По клиенту"});
      const input=sheet.getByRole("searchbox");
      await input.waitFor();
      await sheet.locator("button[aria-pressed]").first().waitFor();
      await capture("list");
      const opts=sheet.locator("button[aria-pressed]");
      assert.equal(await opts.count(),31);
      await activate(sheet.getByText(/^Показать ещё/));
      assert.equal(await opts.count(),61);
      await p.waitForFunction(()=>document.activeElement?.matches("button[aria-pressed]"));
      assert.ok(await opts.nth(31).evaluate(el => el === document.activeElement));
      await input.fill("НетСовпадений");
      await sheet.getByText(/Совпадений нет/).waitFor();
      await input.fill("Sevara");
      await capture("search");
      assert.equal(await opts.count(),2);
      assert.ok(await opts.filter({hasText:/0011/}).count());
      await input.press("ArrowDown");
      assert.ok(await opts.first().evaluate(e=>document.activeElement===e));
      await input.press("Escape");
      await sheet.waitFor({state:"hidden"});
      assert.ok(!new URL(p.url()).searchParams.has("client"));
      await activate(filter);
      await input.fill("0011");
      await activate(opts.first());
      await p.waitForURL(url=>url.searchParams.has("client"));
      await filter.filter({hasText:/0011/}).waitFor();
      assert.equal((await p.getByTestId("cash").textContent()).replace(/\D/g,""),"500000");
      await activate(filter);
      await opts.nth(1).waitFor();
      assert.equal(await opts.nth(1).getAttribute("aria-pressed"),"true");
      await capture("selected");
      await activate(sheet.getByText("Весь кабинет",{exact:true}));
      await p.waitForURL(url=>!url.searchParams.has("client"));
      console.log("PASS",width);
      await p.close();
    }
  }finally{await b.close()}
});

await withTestCabinet("short-list",async user=>{
  await user.inCabinet(async sql=>{
    await sql`insert into glow.clients(name) select 'Учебный клиент '||n from generate_series(1,70) n`;
  });
  const browser=await browserForTest();
  try {
    for (const width of [1093,360]) {
      const p=await browser.newPage({baseURL:base.href, ...localTLS(base),viewport:{width,height:width===360?705:540},hasTouch:width===360,isMobile:width===360,locale:"ru-RU"});
      p.setDefaultTimeout(7000);
      await authenticate(p,user,false);
      await p.goto("/cabinet/finances",{waitUntil:"networkidle"});
      const select=p.locator(".period-client-filter select");
      await select.press("Enter");
      const list=p.getByRole("listbox");
      await list.waitFor();
      await p.keyboard.press("End");
      const last=list.getByRole("option").last();
      await p.waitForTimeout(350);
      assert.ok(await last.evaluate(el=>{
        const rect=el.getBoundingClientRect();
        const owner=document.activeElement;
        return (owner===el||owner?.getAttribute("aria-activedescendant")===el.id)
          && rect.bottom<=innerHeight && rect.top>=0 && el.contains(document.elementFromPoint(rect.left+15,rect.top+15));
      }),"Конец списка виден и доступен");
      await p.keyboard.press("Home");
      await p.keyboard.press("Escape");
      await list.waitFor({state:"hidden"});
      assert.equal(await select.inputValue(),"");
      assert.ok(await select.evaluate(el=>document.activeElement===el));
      await p.close();
      console.log("PASS",width,"навигация в длинном меню, отмена и возврат фокуса");
    }
  } finally { await browser.close(); }
});
