import assert from "node:assert/strict";
import {authenticate,base,browserForTest} from "./local.mjs";
import {withTestCabinet} from "./helpers/n2-cabinet.mjs";

await withTestCabinet("advisor",async user=>{
  await user.inCabinet(async sql=>{
    await sql`insert into glow.cabinet_prefs(key,value) values('cabinet-tier','pro')`;
    await sql`insert into glow.expenses(category,amount_sum,recorded_on)
      values('Аренда',100000,glow.business_date()-32),('Аренда',160000,glow.business_date()-1),
      ('Уборка',20000,glow.business_date()-29),('Уборка',25000,glow.business_date()-3)`;
    const [service]=await sql`insert into glow.services(name,minutes) values('Тестовый уход',45) returning id`;
    for(let i=0;i<14;i++){
      const [client]=await sql`insert into glow.clients(name) values(${"Учебный "+i}) returning id`;
      for(const age of i<10?[34,6]:[34]){
        const [v]=await sql`insert into glow.visits(client_id,visited_on)
          values(${client.id},glow.business_date()-${age}::int) returning id`;
        await sql`insert into glow.charges(client_id,visit_id,service_id,recorded_on,amount_sum)
          values(${client.id},${v.id},${service.id},glow.business_date()-${age}::int,${age===6?150000:200000})`;
      }
    }
  });
  const b=await browserForTest();
  try{
    const p=await b.newPage({baseURL:base.href,viewport:{width:440,height:956},locale:"ru-RU"});
    p.setDefaultTimeout(10000);
    await authenticate(p,user,false);
    await p.goto("/cabinet/analytics",{waitUntil:"networkidle"});
    const root=p.locator("#day-advisor");
    await root.waitFor();
    const more=root.locator("summary");
    if(await more.count())await more.first().click();
    const text=(await root.innerText()).replace(/\s/g,"");
    assert.ok(text.includes("Аренда") && text.includes("60000сум"),"Рост аренды");
    assert.ok(text.includes("65000сум"),"Рост общих расходов");
    assert.ok(text.includes("Новых—0вместо14") && text.includes("повторных—10вместо0"),"Новые и повторные");
    assert.ok(text.includes("Тестовыйуход") && text.includes("−50000сум"),"Вклад услуги в средний чек");
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    if(process.env.ADVICE_SHOT){
      await p.setViewportSize({width:440,height:1500});
      await root.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
      await p.waitForTimeout(350);
      await root.screenshot({path:process.env.ADVICE_SHOT});
    }
    console.log("PASS 2 periods, spending categories, new and returning clients, service contribution");
  }finally{await b.close()}
});
