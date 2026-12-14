import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { authenticate, base, browserForTest } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

const dir = process.env.TONE_SHOTS;
const snapshot = process.env.BASELINE === "1";
if (dir) await mkdir(dir, {recursive:true});
async function capture(page,name,selector){
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(280);
  if (!dir) return;
  const target = selector ? page.locator(selector).first() : page;
  await target.screenshot({path:dir+"/"+name+".png",animations:"disabled"});
}
const theme = async (p,mode) => p.evaluate(t=>localStorage.setItem("glow-theme", t),mode);
async function tone(locator,token) {
  const [actual,expected] = await locator.evaluate((el,name)=>{
    const sample = document.createElement("span");
    sample.style.color = "var(--"+name+")";
    document.body.append(sample);
    const colors=[getComputedStyle(el).color,getComputedStyle(sample).color];
    sample.remove();
    return colors;
  }, token);
  console.log(token, actual);
  if (!snapshot) assert.equal(actual, expected);
}
await withTestCabinet("financial-colors",async user=>{
  await user.inCabinet(async sql=>{
    await sql`insert into glow.cabinet_prefs(cabinet_id,key,value) values(${user.id},'cabinet-tier','pro')
      on conflict(cabinet_id,key) do update set value='pro'`;
    const [c]=await sql`insert into glow.clients(name) values('Учебный клиент') returning id`;
    const [s]=await sql`insert into glow.services(name,minutes,price_sum) values('Учебный приём',60,1000000) returning id`;
    for(const [day,price,received] of [["2025-10-19",1200000,400000],["2025-11-19",1000000,1400000]]){
      const [a]=await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
        values(${c.id},${s.id},${day},'10:00') returning id`;
      await sql`select * from glow.close_appointment(${a.id},gen_random_uuid(),${day},${s.id},${price},0,null,0,${received},'cash',0,'')`;
    }
  });
  const browser=await browserForTest();
  try{
    const page=await browser.newPage({baseURL:base.href,viewport:{width:1440,height:920},locale:"ru-RU",timezoneId:"Asia/Tashkent"});
    await authenticate(page,user,false);
    const href="/cabinet/finances?p=custom&from=2025-11-01&to=2025-11-30&cmp=month";
    if(!snapshot){
      await page.goto("/cabinet/finances?p=custom&from=2025-12-01&to=2025-12-30&cmp=month");
      await page.locator(".finance-context").waitFor();
      await page.locator("#panel-dynamics .chart-lines").waitFor();
      await tone(page.locator(".finance-context"),"ink-2");
    }
    for(const [state,amount] of [["gain",0],["flat",1000000],["loss",100000]]) {
      if(amount)await user.inCabinet(sql=>sql`insert into glow.expenses(category,amount_sum,recorded_on)
        values('Учебный расход',${amount},'2025-11-20')`);
      for(const mode of ["light","dark"]){
        await theme(page,mode);
        await page.goto(href);
        await page.locator(".kpi-key").first().waitFor();
        await tone(page.locator(".kpi-key .kpi-value").first(),"ink");
        await tone(page.getByTestId("cash-delta"),"good");
        await tone(page.getByTestId("revenue-delta"),"bad");
        await tone(page.getByTestId("period-debt-delta"),"good");
        if(state==="gain")await capture(page,"cash-"+mode);
        await page.getByRole("tab",{name:"Планирование"}).click();
        await page.locator("#profit").waitFor();
        if(!snapshot){
          const value=page.locator("#profit [data-result="+state+"]");
          await value.waitFor();
          await tone(value,state==="flat"?"ink":state);
          const text=(await value.innerText()).replace(/\s/g,"");
          assert.match(text, state==="gain" ? /^1000000сум$/ : state==="flat" ? /^0сум$/ : /^[−-]100000сум$/);
        }
        await capture(page,state+"-"+mode,"#profit");
      }
    }
  } finally {await browser.close();}
});
await withAdminBrowser(async({context})=>{
  for(const mode of ["light","dark"]){
    const ctx=await context(1440,mode),page=await ctx.newPage();
    await page.goto("/admin/billing?view=money");
    await page.getByRole("heading",{name:"Деньги сервиса"}).waitFor();
    if(!snapshot){
      const value=page.locator('[aria-label="Финансовый результат"] [data-result]');
      const result=await value.getAttribute("data-result");
      await tone(value,result==="flat"?"ink":result);
    }
    await capture(page,"service-"+mode);
    await ctx.close();
  }
});
console.log("PASS");
