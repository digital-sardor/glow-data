import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {webkit} from "playwright";
import {seedControlExample} from "../scripts/control-example.mjs";
import {authenticate,base,localTLS,cleanCabinet,credentials,query} from "./local.mjs";
import {demoImage,removeCabinetPhotos,storage} from "./storage.mjs";

// Одна смена на данных контрольного примера. Считаем tap в интерфейсе,
// без системного диалога фотографии, прокрутки и клавиш цифровой клавиатуры.
const baseline=process.env.SHIFT_BASELINE==="1";
const dir=process.env.SHIFT_SHOTS;
if(dir)await mkdir(dir,{recursive:true});
const browser=await webkit.launch();
try{
 for(const width of (process.env.SHIFT_WIDTHS||"402,440").split(",").map(Number)){
  const owner=credentials("shift");
  const ctx=await browser.newContext({baseURL:base.href,...localTLS(base),locale:"ru-RU",timezoneId:"Asia/Tashkent",
   viewport:{width,height:({320:640,375:812,402:874,440:956})[width]},isMobile:true,hasTouch:true});
  const p=await ctx.newPage();
  p.setDefaultTimeout(10000);
  const errors=[];
  p.on("pageerror",e=>errors.push(e.name));
  let taps=0,fields=0,delay=0;
  const tap=async el=>{await el.tap();taps++};
  const fill=async(el,text)=>{await tap(el);await el.fill(text);fields++};
  const shot=async(name,el)=>{
    if(!dir)return;
    const t=performance.now();
    if(el)await el.evaluate(e=>e.scrollIntoView({block:"center",behavior:"instant"}));
    await p.waitForTimeout(name==="done"?1100:280);
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name);
    await p.screenshot({path:dir+"/"+name+"-"+width+".png",scale:"css"});
    delay+=performance.now()-t;
  };
  try{
   await p.addInitScript(dark=>{
     Object.defineProperty(navigator,"standalone",{value:true});
     localStorage.setItem("glow-theme",dark?"dark":"light");
   },width===440);
   await authenticate(p,owner);
   const ids=await seedControlExample(owner.email);
   await p.goto("/cabinet",{waitUntil:"networkidle"});
   const booking=p.getByRole("link",{name:"10:00 · Дилноза",exact:true});
   await booking.waitFor();
   await shot("today");
   const start=performance.now();
   delay=0;
   await tap(booking);
   const prev=p.getByRole("region",{name:"Прошлый визит"});
   await prev.waitFor();
   await shot("visit");
   await tap(prev.getByRole("link",{name:/Фото после/}));
   await p.waitForFunction(()=>document.querySelector("img")?.naturalWidth===360);
   await tap(p.getByRole("button",{name:"Закрыть просмотр"}));
   const capture=p.getByRole("region",{name:"Фото текущего приёма"});
   await capture.getByLabel("Снять или выбрать фото").setInputFiles({name:"study.png",mimeType:"image/png",buffer:demoImage});
   await capture.getByText(/Фото «До» сохранено/).waitFor();
   const f=p.getByRole("region",{name:"Закрытие приёма"});
   const batch=f.getByLabel("Партия",{exact:true});
   const shortcut=f.getByRole("button",{name:/Выбрать партию B/});
   await shot("stock",baseline?batch:shortcut);
   if(!baseline){
     await tap(shortcut);
   }else{
     await tap(batch);
     await tap(p.locator('.select-list [role=option]').filter({hasText:"Партия B"}));
   }
   const amount=f.getByLabel("Количество из партии");
   await amount.waitFor();
   assert.equal(await amount.inputValue(),"");
   await tap(f.getByRole("button",{name:"1,0",exact:true}));
   await shot("amount",amount);
   const follow=f.getByRole("radio",{name:"через 3–4 недели"});
   if(await follow.getAttribute("aria-checked")!=="true")await tap(follow);
   await shot("payment",f.getByRole("heading",{name:"Оплата",exact:true}));
   await tap(f.getByRole("button",{name:"Завершить",exact:true}));
   const receipt=p.getByRole("region",{name:"Приём завершён"});
   await receipt.getByText(/Партия B/).first().waitFor();
   await shot("receipt");
   const visit=taps;
   const again=receipt.getByRole("link",{name:"Записать снова"});
   const repeatUrl=await again.getAttribute("href");
   if(!baseline)assert.equal(await p.getByText("Приём сохранён",{exact:true}).count(),0);
   await tap(again);
   const sheet=p.getByRole("dialog",{name:"Записать клиента"});
   await sheet.waitFor();
   await shot("repeat");
   if(width===375 && !baseline){
     // Уменьшаем доступную высоту при вводе. Это не моделирует системную клавиатуру.
     await p.setViewportSize({width,height:480});
     const field=sheet.locator('input[name=service]');
     await field.focus();
     await field.evaluate(el=>el.scrollIntoView({block:"center",behavior:"instant"}));
     await shot("keyboard");
     assert.ok(await field.evaluate(el=>{
       const b=el.getBoundingClientRect();
       return el===document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);
     }),"Поле услуги перекрыто панелью");
     await p.setViewportSize({width,height:812});
   }
   assert.ok(await sheet.locator('input[name=service]').inputValue());
   const time=sheet.getByLabel("Время записи");
   if(!baseline)assert.equal(await time.inputValue(),"10:00");
   assert.ok(await time.inputValue(),"Для повтора предложено время");
   await tap(sheet.getByRole("button",{name:"Записать",exact:true}));
   await p.waitForURL(u=>u.searchParams.has("booked"));
   const back=p.getByRole("link",{name:"Вернуться к сегодняшнему дню"});
   await back.waitFor();
   await tap(back);
   const close=p.locator("#day-close");
   await close.waitFor();
   const repeat=taps-visit;
   await shot("day",close);
   if(!await close.locator(".dayplan-close[open]").count())await tap(close.locator(".dayplan-close-open"));
   const cash=close.locator("#day-cash");
   if(!await cash.evaluate(e=>e.open))await tap(cash.locator("summary"));
   await shot("cash",cash);
   if(!baseline)await p.locator("[data-sonner-toast]").filter({hasText:"Записана:"}).waitFor({state:"hidden"});
   await fill(cash.getByLabel("Наличные на начало дня"),"0");
   await fill(cash.getByLabel("Наличные при пересчёте"),"0");
   await tap(cash.getByRole("button",{name:"Сохранить сверку"}));
   await close.getByText("Всё закрыто. Вечер ваш.").waitFor();
   const ms=Math.round(performance.now()-start-delay);
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
   await shot("done",close);
   assert.equal(query(`select count(*) from glow.visits where appointment_id='${ids.appointment}'`),"1");
   assert.equal(query(`select count(*) from glow.appointments where client_id='${ids.client}' and scheduled_on>glow.business_date()`),"1");
   if(!baseline){
     assert.ok(taps<=14,"Лишние действия в смене");
     await p.goto(repeatUrl,{waitUntil:"networkidle"});
     await sheet.waitFor();
     assert.equal(await sheet.getByText(/время как в прошлый раз/i).count(),0,"Занятое время не предлагается как свободное");
     const explicit=new URL(repeatUrl,base);
     explicit.searchParams.set("time","15:30");
     await p.goto(explicit.href,{waitUntil:"networkidle"});
     assert.equal(await time.inputValue(),"15:30","Время из расписания важнее прошлого визита");
   }
   assert.deepEqual(errors,[]);
   console.log({width,visit,repeat,closing:taps-visit-repeat,taps,fields,ms});
  }catch(e){if(dir)await p.screenshot({path:dir+"/error.png"});throw e}
  finally{await ctx.close();await removeCabinetPhotos(owner.email);await cleanCabinet(owner.email)}
 }
}finally{await browser.close();storage.destroy()}
