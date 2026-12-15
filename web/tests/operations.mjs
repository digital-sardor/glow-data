import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { authenticate,base,browserForTest } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

const shots=process.env.OPS_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const capture=async(p,name)=>{
  await p.waitForTimeout(320);
  assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  if(shots)await p.screenshot({path:shots+"/"+name+".png",scale:"css",fullPage:true});
};
await withTestCabinet("operations",async user=>{
  await user.inCabinet(sql=>sql`insert into glow.clients(name) select 'Учебный '||i from generate_series(1,175)i`);
  const b=await browserForTest();
  try {
    const p=await b.newPage({baseURL:base.href,viewport:{width:390,height:750},hasTouch:true,isMobile:true});
    p.setDefaultTimeout(10000);
    const send=(data,origin=base.origin)=>p.request.post("/api/runtime",{headers:{origin},data});
    const batch=[{op:"search",ms:75}];
    assert.equal((await send(batch)).status(),401);
    await authenticate(p,user,false);
    assert.equal((await send(batch,"https://example.invalid")).status(),403);
    for(const invalid of [[{op:"save",ms:5}],[{op:"script",ms:0,text:"private"}],[{op:"unknown",ms:0}],Array(21).fill(batch[0])])
      assert.equal((await send(invalid)).status(),400);
    assert.equal((await send([{op:"script",ms:0,text:"x".repeat(2500)}])).status(),413);
    assert.equal((await send(batch)).status(),204);
    const sent=[];
    p.on("request",r=>{if(r.url().endsWith("/api/runtime"))sent.push(...r.postDataJSON())});
    await p.goto("/cabinet/clients?view=list",{waitUntil:"networkidle"});
    await p.context().setOffline(true);
    const field=p.getByLabel("Поиск клиента");
    await field.fill("Учебный 175");
    await p.getByText(/Не удалось загрузить список/).waitFor();
    await p.getByText(/Нет связи/).first().waitFor();
    await capture(p,"offline");
    const uploaded=p.waitForResponse(r=>r.url().endsWith("/api/runtime"));
    await p.context().setOffline(false);
    assert.equal((await uploaded).status(),204);
    await p.locator(".cl-row").getByText("Учебный 175",{exact:true}).waitFor();
    await p.evaluate(()=>{
      window.dispatchEvent(new ErrorEvent("error",{message:"sensitive",error:new Error("sensitive")}));
      window.dispatchEvent(new Event("pagehide"));
    });
    await p.waitForTimeout(500);
    for(const op of ["offline","script","search"])assert.ok(sent.some(row=>row.op===op),op);
    assert.ok(sent.every(row=>Object.keys(row).sort().join()==="ms,op"));
    assert.ok(!JSON.stringify(sent).includes("sensitive"));
    console.log("PASS: origin, limits, offline recovery, bounded events");
    await p.goto("/cabinet",{waitUntil:"networkidle"});
    await p.getByRole("link",{name:"Записать клиента",exact:true}).first().tap();
    const sheet=p.getByRole("dialog",{name:"Записать клиента"});
    const name=sheet.getByLabel("Клиент",{exact:true});
    await name.fill("Тест без сети");
    await sheet.getByLabel("Время записи").fill("14:30");
    const submit=sheet.getByRole("button",{name:"Записать",exact:true});
    const sentForms=[];
    p.on("request",r=>{if(r.method()==="POST"&&new URL(r.url()).pathname==="/cabinet")sentForms.push(1)});
    await p.context().setOffline(true);
    await submit.tap();
    await sheet.getByText(/Форма не отправлена/).waitFor();
    await capture(p,"offline-form");
    await p.context().setOffline(false);
    await sheet.getByText(/Форма не отправлена/).waitFor({state:"hidden"});
    assert.equal(await name.inputValue(),"Тест без сети");
    const count=async()=>user.inCabinet(async sql=>(await sql`select count(*)::int n from glow.appointments`)[0].n);
    assert.equal(await count(),0);
    assert.equal(sentForms.length,0);
    await submit.tap();
    await p.waitForURL(url=>url.searchParams.has("booked"));
    assert.equal(await count(),1);
    console.log("PASS: form retained, no replay, one booking after explicit retry");
  } finally{await b.close()}
});

await withAdminBrowser(async({context,report})=>{
  const system=await report("system");
  assert.ok(system.runtime.some(r=>r.operation==="search" && r.failed>0 && r.p95>0));
  assert.ok(system.runtime.some(r=>r.operation==="script" && r.median===null));
  for(const width of [320,390,911,1093,1720]){
    const ctx=await context(width,width===911?"dark":"light");
    try{
      const p=await ctx.newPage();
      p.setDefaultTimeout(10000);
      await p.setViewportSize({width,height:width===911?460:width===1093?540:750});
      await p.goto("/admin/system");
      await p.getByRole("heading",{name:"Скорость и сбои"}).waitFor();
      await p.getByText("Рассчитать расходы и объём фото").click();
      await p.getByLabel("Постоянно в месяц, сум").fill("100000");
      await p.getByLabel("На кабинет в месяц, сум").fill("2000");
      await p.getByRole("group",{name:"Количество кабинетов"}).getByText("500",{exact:true}).click();
      const amounts=await p.locator(".capacity-output dd").allTextContents();
      assert.equal(amounts[1].replace(/\D/g,""),"1100000");
      assert.equal(amounts[2].replace(/\D/g,""),"2200");
      await p.getByText("Оценить расходы на облако",{exact:true}).click();
      const cloud=p.locator(".capacity details .capacity-output dd");
      assert.equal((await cloud.last().innerText()).replace(/\D/g,""),"4926");
      await p.getByRole("group",{name:"Количество кабинетов"}).getByRole("button",{name:/1\s*000/}).click();
      assert.equal((await cloud.last().innerText()).replace(/\D/g,""),"7815");
      await capture(p,"system-"+width);
      if(shots){
        await p.locator(".capacity").evaluate(el=>el.scrollIntoView({block:"center"}));
        await p.waitForTimeout(330);
        await p.screenshot({path:shots+"/calculator-"+width+".png",scale:"css"});
      }
      console.log("PASS system",width);
    }finally{await ctx.close()}
  }
});
