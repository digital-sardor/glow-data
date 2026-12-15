import { localTLS } from "./local.mjs";
import {strict as assert} from "node:assert";
import {mkdir} from "node:fs/promises";
import {authenticate,base,browserForTest} from "./local.mjs";
import {withTestCabinet} from "./helpers/n2-cabinet.mjs";
const shots=process.env.WORKDAY_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
const b=await browserForTest();
try{
 for(const [width,height,scale] of process.env.TEST_BROWSER==="webkit"?[[390,750,1],[320,610,1]]:[[1093,540,1.25],[911,460,1.5],[1720,926,1]]){
  await withTestCabinet("workday",async user=>{
    await user.inCabinet(sql=>sql`insert into glow.clients(name) select 'Учебная '||to_char(i,'FM000') from generate_series(1,180) i`);
    const p=await b.newPage({baseURL:base.href, ...localTLS(base),viewport:{width,height},deviceScaleFactor:scale,hasTouch:width<500,isMobile:width<500,locale:"ru-RU"});
    p.setDefaultTimeout(12000);
    const hit=x=>width<500?x.tap():x.click();
    const capture=async name=>{
      await p.waitForTimeout(330);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(shots)await p.screenshot({path:shots+"/"+name+"-"+width+".png",scale:"css"});
    };
    await authenticate(p,user,false);
    const open=p.getByRole("link",{name:"Записать клиента",exact:true}).first();
    const sheet=p.getByRole("dialog",{name:"Записать клиента"});
    const field=sheet.getByLabel("Клиент",{exact:true});
    const service=sheet.locator("input[name=service]");
    await hit(open);
    await field.fill("Учебная Мария");
    await service.fill("Уход");
    await sheet.getByLabel("Время записи").fill("12:45");
    const key=await sheet.locator("[name=bookingKey]").inputValue();
    await hit(sheet.locator(".sheet-head button"));
    await sheet.waitFor({state:"hidden"});
    await hit(open);
    await sheet.getByText("Черновик восстановлен").filter({visible:true}).waitFor();
    assert.equal(await field.inputValue(),"Учебная Мария");
    assert.equal(await service.inputValue(),"Уход");
    assert.equal(await sheet.locator("[name=bookingKey]").inputValue(),key);
    assert.equal(await sheet.getByLabel("Время записи").inputValue(),"12:45");
    await sheet.locator('[data-draft-state="saved"]').waitFor();
    await p.reload({waitUntil:"networkidle"});
    await sheet.getByText("Черновик восстановлен").filter({visible:true}).waitFor();
    assert.equal(await field.inputValue(),"Учебная Мария");
    assert.equal(await service.inputValue(),"Уход");
    assert.equal(await sheet.locator("[name=bookingKey]").inputValue(),key);
    await capture("restored");
    if (width === 911) assert.ok(await sheet.getByLabel("Время записи").evaluate(el=>{
      const r=el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
    }),"Время доступно над панелью");

    await hit(sheet.getByText("Начать заново").filter({visible:true}));
    await p.waitForFunction(()=>!document.body.innerText.includes("Черновик восстановлен"));
    assert.equal(await field.inputValue(),"");
    await field.fill("Учебная Мария");
    await sheet.getByLabel("Время записи").fill("12:45");
    await hit(sheet.getByRole("button",{name:"Записать",exact:true}));
    await p.waitForURL(url=>url.searchParams.has("booked"));
    await hit(open);
    await field.waitFor();
    assert.equal(await field.inputValue(),"");
    await p.goto("/cabinet#quick-appointment",{waitUntil:"networkidle"});
    await field.waitFor();
    assert.equal(await field.inputValue(),"","После записи старый черновик удалён");
    await p.goto("/cabinet/clients?view=list&q=Учебная",{waitUntil:"networkidle"});
    const rows=p.locator(".cl-row");
    await hit(p.getByRole("button",{name:/Показать ещё/}));
    const target=rows.nth(78);
    await target.waitFor();
    await target.evaluate(el=>el.scrollIntoView({block:"center"}));
    await p.waitForTimeout(260);
    const href=await target.getAttribute("href");
    if(width>=1100)await hit(target);
    await hit(target);
    await p.waitForURL(u=>u.pathname===href);
    await p.goBack();
    await target.waitFor();
    await capture("return");
    assert.equal(await target.getAttribute("href"),href);
    assert.ok(await target.evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.top>=0 && r.bottom<=innerHeight;
    }),"Вернулись к видимой строке");
    assert.equal(await p.getByLabel("Поиск клиента").inputValue(),"Учебная");
    await p.close();
    console.log("PASS",width);
  });
 }
}finally{await b.close()}
