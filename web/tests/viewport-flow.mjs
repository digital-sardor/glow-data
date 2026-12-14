import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { authenticate, base, browserForTest, openTestPage } from "./local.mjs";
import { withLayoutCabinet } from "./helpers/n2-layout-fixture.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

const shots=process.env.VIEWPORT_SHOTS;
if (shots) await mkdir(shots,{recursive:true});
const profiles=[
  [1093,540,"Win32"],[1366,645,"Win32"],[1440,786,"MacIntel"],[1720,926,"MacIntel"],[360,705,"iPhone"],[390,750,"iPhone"]
];
const errors=[];
const verify=(ok,message)=>{if(!ok) errors.push(message)};
const waitFrame=p=>p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
const picture=async (page,name,width)=>{
  if(shots) await page.screenshot({path:shots+"/"+name+"-"+width+".png",animations:"disabled"});
};
const viewport=async(p,width,height,os)=>{
  // Только локальный контекст. Проверяем обе подписи сочетания клавиш
  // независимо от клавиатуры машины, которая запускает Playwright.
  assert.ok(["127.0.0.1", "localhost"].includes(base.hostname));
  await p.addInitScript(platform=>Object.defineProperty(navigator,"platform",{value:platform,configurable:true}),os);
  await p.setViewportSize({width,height});
  p.setDefaultTimeout(15000);
};
const inWindow=async (p,locator,label)=>{
  await waitFrame(p);
  const ok=await locator.evaluate(el=>{
    const r=el.getBoundingClientRect();
    const h=window.visualViewport?.height??innerHeight;
    const x=r.x+r.width/2, y=r.y+r.height/2;
    return r.width>0 && r.top>=-1 && r.bottom<=h+1 && r.x>=-1 && r.right<=innerWidth+1 &&
      el.contains(document.elementFromPoint(x,y));
  });
  verify(ok,label);
};
const open=async(p,path)=>{
  await openTestPage(p,path);
  await p.waitForLoadState("networkidle");
  await p.evaluate(()=>document.fonts.ready);
  await waitFrame(p);
  verify(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Горизонтальная прокрутка "+path);
};
const shortcut=async(p,locator,width,os)=>{
  const expected=os==="Win32"?"Ctrl K":"⌘ K";
  await locator.filter({hasText:expected}).first().waitFor({state:"attached"});
  await p.keyboard.press(os==="Win32"?"Control+k":"Meta+k");
  await p.getByRole("dialog").first().waitFor();
  await p.keyboard.press("Escape");
  await p.getByRole("dialog").first().waitFor({state:"hidden"});
};

await withLayoutCabinet(async(user,id,ids)=>{
 const b=await browserForTest();
 try{
  const init=await b.newPage({baseURL:base.href});
  await authenticate(init,user,false);
  const cookies=await init.context().cookies();
  for(const [width,height,os] of profiles){
   const touch=width<700;
   const ctx=await b.newContext({baseURL:base.href,locale:"ru-RU",timezoneId:"Asia/Tashkent",reducedMotion:"reduce",isMobile:touch,hasTouch:touch});
   await ctx.addCookies(cookies);
   const p=await ctx.newPage();
   await viewport(p,width,height,os);
   await open(p,"/cabinet?day="+ids.day);
   if(!touch){
    await inWindow(p,p.locator(".nav .profile-trigger"),width+" Профиль");
    await inWindow(p,p.locator(".appt").first(),width+" Строка дня");
    await shortcut(p,p.locator(".nav .growth-search-trigger kbd"),width,os);
   }
   for(const [name,path,last] of [
    ["booking","/cabinet#quick-appointment",'input[name="service"]'],
    ["receipt","/cabinet/stock#receive",null]
   ]){
    await open(p,path);
    const modal=p.getByRole("dialog").first();
    await modal.waitFor();
    const action=modal.locator(".form-actions button[type=submit]").first();
    await inWindow(p,action,width+" "+name+" кнопка");
    await picture(p,name,width);
    if (name==="booking") {
      const input=modal.getByRole("combobox",{name:"Клиент",exact:true});
      await input.fill("Вымышленная запись для проверки высоты");
      await modal.locator("input[name=phone]").waitFor();
      await inWindow(p,action,width+" новая клиентка, добавлено поле телефона");
      await input.fill("");
      await inWindow(p,action,width+" телефон убран");
    }
    if(touch) await p.setViewportSize({width,height:380});
    const field=name==="receipt" ? modal.getByLabel("Себестоимость единицы, сум",{exact:true}) : modal.locator(last);
    await waitFrame(p);
    await field.focus();
    verify(await field.evaluate(el=>document.activeElement===el),width+" "+name+" фокус");
    await waitFrame(p);
    await inWindow(p,field,width+" "+name+" последнее поле");
    await inWindow(p,action,width+" "+name+" после фокуса");
    await inWindow(p,modal.locator(".sheet-head button"),width+" "+name+" закрытие");
    if(touch) await picture(p,name+"-short",width);
    await p.keyboard.press("Escape");
    await modal.waitFor({state:"hidden"});
    if(touch) await p.setViewportSize({width,height});
   }
   await open(p,"/cabinet/clients?view=board");
   const board=p.locator(".cl-board");
   await board.waitFor();
   if(!touch)verify(await board.evaluate(e=>e.scrollWidth<=e.clientWidth+1),width+" Доска клиентов");
   else verify(await board.evaluate(e=>{e.scrollLeft=e.scrollWidth;return e.scrollLeft>0}),width+" Прокрутка доски клиентов");
   await open(p,"/cabinet/clients/"+ids.client+"#money");
   const summary=p.locator("#panel-money .ledger-sum");
   await summary.waitFor();
   const columns=await summary.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(" ").length);
   verify(columns===(touch?2:4),width+" Число столбцов расчётов "+columns);
   await ctx.close();
   console.log("Кабинет",width,height,os,errors.length);
  }
  for(const [width,height] of profiles.filter(([w])=>[390,1093,1720].includes(w))){
   const guest=await b.newPage({baseURL:base.href,viewport:{width,height},hasTouch:width<700,isMobile:width<700,locale:"ru-RU"});
   for(const [path,name] of [["/","home"],["/admin/login","owner-login"],["/admin/setup","owner-setup"]]){
    await open(guest,path);await picture(guest,name,width);
   }
   for(const path of ["/booking/unavailable","/review/unavailable"]){
    await guest.goto(path);
    await guest.waitForLoadState("networkidle");
    await picture(guest,path.split("/")[1]+"-unavailable",width);
   }
   await guest.close();
  }
 } finally {await b.close()}
});

await withAdminBrowser(async({context})=>{
 for(const [width,height,os] of profiles){
  const ctx=await context(width);
  const p=await ctx.newPage();
  await viewport(p,width,height,os);
  await open(p,"/admin/sales");
  if(width>=1000){
   await inWindow(p,p.locator(".adm-rail .adm-logout"),width+" Выход из панели");
   await inWindow(p,p.locator(".adm-rail .adm-list a").last(),width+" Журнал");
   await shortcut(p,p.locator(".adm-find kbd"),width,os);
   const board=p.locator(".board:visible").first();
   verify(await board.evaluate(e=>e.scrollWidth<=e.clientWidth+1),width+" Стадии продаж");
  }else{
   await p.locator(".adm-more > summary").click();
   await p.setViewportSize({width:667,height:320});
   const popup=p.locator(".adm-more-panel");
   await waitFrame(p);
   verify(await popup.evaluate(e=>e.getBoundingClientRect().top>=0),"Меню Ещё на низком экране");
   await popup.locator(".adm-logout").scrollIntoViewIfNeeded();
   await inWindow(p,popup.locator(".adm-logout"),"Выход из меню Ещё");
  }
  await ctx.close();
  console.log("Панель",width,height,os,errors.length);
 }
});
assert.deepEqual(errors,[]);
console.log("PASS Низкие окна, формы, клавиатура, поиск, навигация и доски");
