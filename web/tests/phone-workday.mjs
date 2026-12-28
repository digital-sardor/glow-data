import assert from "node:assert/strict";
import {webkit} from "playwright";
import {authenticate,base,localTLS,openTestPage,query} from "./local.mjs";
import {withLayoutCabinet} from "./helpers/n2-layout-fixture.mjs";

const browser=await webkit.launch();
try {
 await withLayoutCabinet(async(user,id,ids)=>{
  query(`insert into glow.cabinet_prefs(cabinet_id,key,value) values ('${id}','cabinet-tier','pro') on conflict(cabinet_id,key) do update set value=excluded.value`);
  const init=await browser.newPage({baseURL:base.href,...localTLS(base)});
  await authenticate(init,user,false);
  for(const [width,height] of [[402,874],[440,956],[375,812],[320,640]]){
   const ctx=await browser.newContext({baseURL:base.href,...localTLS(base),locale:"ru-RU",timezoneId:"Asia/Tashkent",
    storageState:await init.context().storageState(),viewport:{width,height},hasTouch:true,isMobile:true,reducedMotion:"reduce"});
   try {
    const p=await ctx.newPage();
    p.setDefaultTimeout(10000);
    const errors=[];
    let screen="calendar";
    p.on("pageerror",e=>errors.push({width,screen,error:e.name.split(":")[0]}));
    const open=async path=>{
     // Finish the previous interaction before replacing its document.
     // Do not discard failures from late WebKit resource requests.
     await openTestPage(p,"/cabinet"+path);
     await p.waitForLoadState("networkidle");
     screen=path.includes("appointments")?"payment":path.includes("clients")?"clients":
       path.startsWith("#")?"booking":"calendar";
     assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    };
    const button=name=>p.getByRole("button",{name,exact:true});
    const fits=async locator=>{
     const ok=await locator.evaluate(e=>{
       const r=e.getBoundingClientRect();
       return r.width>=43.9 && r.height>=43.9 && r.left>=0 && r.right<=innerWidth+1 &&
         e.scrollWidth<=e.clientWidth+1 && e.scrollHeight<=e.clientHeight+1;
     });
     assert.ok(ok,width+" "+await locator.innerText());
    };
    await open("?day="+ids.day);
    if(base.protocol==="https:"){
      await p.waitForFunction(()=>navigator.serviceWorker.controller?.state==="activated");
    }
    const today=p.getByRole("link",{name:"Вернуться к сегодняшнему дню"});
    await fits(today);
    await today.tap();
    await p.getByRole("heading",{name:"Сегодня",exact:true}).waitFor();
    await p.waitForURL(u=>u.pathname==="/cabinet" && !u.searchParams.has("day"));
    await open("#quick-appointment");
    await p.getByRole("dialog").waitFor();
    const options=p.locator(".booking-duration button");
    for(const item of await options.all())await fits(item);
    await options.first().tap();
    assert.equal(await options.first().getAttribute("aria-pressed"),"true");
    await p.keyboard.press("Escape");
    await p.getByRole("dialog").waitFor({state:"hidden"});
    await open("/clients");
    const segments=p.getByRole("group",{name:"Сегменты"});
    const more=segments.locator(".cl-seg-more:visible");
    await fits(more);
    if(width>=375){
      const aligned=await segments.evaluate(group=>{
        const counters=[...group.querySelectorAll(".chip[data-seg] .count")];
        const original=counters.map(el=>el.textContent);
        try{
          for(const el of counters)el.textContent="26";
          const buttons=[...group.querySelectorAll(".chip")].filter(el=>el.getClientRects().length);
          const top=buttons[0].getBoundingClientRect().top;
          return buttons.every(el=>Math.abs(el.getBoundingClientRect().top-top)<1);
        }finally{counters.forEach((el,i)=>{el.textContent=original[i]})}
      });
      assert.ok(aligned,"Expand button moved to its own row at "+width);
    }
    await more.tap();
    const booked=segments.locator('[data-seg="booked"]');
    await booked.tap();
    await more.tap();
    await booked.waitFor();
    assert.equal(await booked.getAttribute("aria-pressed"),"true");
    await p.locator(".cl-main .cl-row").first().waitFor();
    await open("/appointments/"+ids.open);
    await fits(button("К оплате"));
    await fits(button("Завершить"));
    const dock=p.locator(".form-actions-dock");
    const pay=p.getByRole("heading",{name:"Оплата",exact:true});
    await button("К оплате").tap();
    await button("К фото").waitFor();
    const field=p.getByLabel("Получено сейчас, сум");
    assert.ok(await pay.evaluate(e=>e===document.activeElement));
    const amount=await field.boundingBox(),bar=await dock.boundingBox();
    assert.ok(amount.y>=0&&amount.y+amount.height<bar.y);
    const paid=p.getByRole("group",{name:"Полная оплата приёма"}).getByRole("button",{name:/Карта/});
    await paid.tap();
    const entered=await field.inputValue();
    assert.ok(entered.replace(/\D/g,"").length>0);
    await button("К фото").tap();
    await button("К оплате").waitFor();
    await button("К оплате").tap();
    assert.equal(await field.inputValue(),entered);
    assert.equal(await p.getByLabel("Способ оплаты").inputValue(),"card");
    assert.equal(query(`select count(*) from glow.visits where appointment_id='${ids.open}'`),"0");
    assert.deepEqual(errors,[]);
    console.log("PASS",width,"booking, segments, payment, photo, preserved amount, no submit");
   } finally {await ctx.close()}
  }
 });
}finally{await browser.close()}
