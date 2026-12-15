import assert from "node:assert/strict";
import { authenticate, base, browserForTest, openTestPage, query } from "./local.mjs";
import { withLayoutCabinet } from "./helpers/n2-layout-fixture.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

const widths = [320, 360, 390, 768, 1024, 1440, 1720];
// Измеряем реальные строки после загрузки шрифта. Отсутствие прокрутки
// вбок само по себе не исключает наложение подписи на сумму.
async function check(page, name, selector, sizes = widths) {
  await page.locator(selector).first().waitFor();
  await page.locator(".skel:visible").first().waitFor({state:"hidden"});
  await page.evaluate(()=>document.fonts.ready);
  for (const width of sizes) {
    await page.setViewportSize({ width, height: 900 });
    // Проверяем установившуюся ширину после смены брейкпоинта и загрузки шрифтов.
    await page.evaluate(async () => {
      await document.fonts.ready;
      const frame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
      for(let i=0;i<3;i++)await frame();
    });
    const errors=await page.evaluate(name=>{
      const issues=[];
      const rect=node=>node.getBoundingClientRect();
      const visible=s=>Array.from(document.querySelectorAll(s)).filter(e=>rect(e).width>0 && rect(e).height>0);
      const same=(a,b,msg)=>{if(Math.abs(a-b)>1.1) issues.push([msg,a,b])};
      const center=e=>rect(e).top+rect(e).height/2;
      const docWidth=document.documentElement.scrollWidth;
      if(docWidth>innerWidth+1) {
        const outside=visible("body *").filter(el=>rect(el).right>innerWidth+1)
          .slice(0,8).map(el=>[el.tagName,el.getAttribute("class"),Math.ceil(rect(el).right)]);
        issues.push(["Горизонтальный выход страницы",innerWidth,docWidth,outside]);
      }
      for(const row of visible(".kpis > .kpi, .kpi-strip > div, .kpi-strip > a, .an-answer:not([data-text])")){
        const caption=row.querySelector("dt"), amount=row.querySelector(".kpi-value,.strip-value,.an-big");
        if(!caption || !amount || rect(amount).height===0) continue;
        const range=document.createRange();
        range.selectNodeContents(caption);
        const space=rect(amount).top-Math.max(rect(caption).bottom,rect(range).bottom);
        if(rect(caption).height<5 || space<1) issues.push(["Подпись и число",caption.textContent,space]);
      }
      for(const row of visible(".cl-toolbar-segments .chip, .dt-sets > .chip, .st-root > .cl-segments .chip")){
        const count=row.querySelector(".count");
        if(!count) continue;
        same(center(row),center(count),"Счётчик смещён");
        if(Number(getComputedStyle(count).fontWeight)>580) issues.push("Жирный счётчик");
      }
      for(const row of visible(".page-actions .btn, .seg [aria-pressed], .seg [aria-current], .sheet .btn-primary")){
        const icon=row.querySelector(":scope > svg");
        if(icon && rect(icon).height && rect(row).height<=50) same(center(row),center(icon),"Смещена иконка");
      }
      if(name==="stock") {
        for(const tile of visible(".st-pulse .cl-pulse-tile")){
          const note=tile.querySelector(".cl-pulse-note");
          if(note && rect(note).bottom>rect(tile).bottom+1) issues.push("Подпись вышла за карточку склада");
        }
      }
      if(name==="day") {
        const days=visible(".agenda .week a").map(rect);
        if(days.some((day,i)=>i>0 && day.left<days[i-1].right-0.5)) issues.push("Перекрываются дни недели");
        for(const label of visible(".nav-link > span:not(.count)")){
          if(label.clientWidth && label.scrollWidth>label.clientWidth+1) issues.push("Обрезана навигация");
        }
        const page=document.querySelector(".page.agenda");
        for(const e of visible(".agenda > .page-head, .agenda > #day-counter, .agenda > .cols-flow"))
          same(rect(e).width,rect(page).width,"Сжалась колонка дня");
        const bell=document.querySelector(".dayplan-notifications > a");
        const switcher=document.querySelector(".schedule-views > .seg");
        if(bell && switcher){
          same(center(bell),center(switcher),"Уведомления и вид расписания");
          if(rect(bell).left-rect(switcher).right<5) issues.push("Кнопки наложились");
        }
      }
      if(name==="booking") {
        const title=document.querySelector(".sheet-head h2");
        const input=document.querySelector(".sheet input[name=name]");
        same(rect(title).left,rect(input).left,"Край заголовка и поля");
        same(rect(input).right,rect(document.querySelector(".sheet .btn-primary")).right,"Край поля и кнопки");
      }
      return issues;
    },name);
    assert.deepEqual(errors,[],name+" при ширине "+width+" px");
  }
  console.log("PASS",name,sizes.join(","));
}

await withLayoutCabinet(async (user,id,ids)=>{
  query(`insert into glow.cabinet_prefs (cabinet_id,key,value) values ('${id}','cabinet-tier','pro')
    on conflict(cabinet_id,key) do update set value=excluded.value`);
  const browser=await browserForTest();
  try {
    const p=await browser.newPage({baseURL:base.href,locale:"ru-RU",timezoneId:"Asia/Tashkent",reducedMotion:"reduce"});
    await authenticate(p,user,false);
    for(const [name,path,selector] of [
      ["day","/cabinet?day="+ids.day,"#day-counter"],
      ["booking","/cabinet?day="+ids.day+"#quick-appointment",".sheet .combo"],
      ["finances","/cabinet/finances",".kpis .kpi-value"],
      ["analytics","/cabinet/analytics#prices","#panel-prices .chart-stage"],
      ["stock","/cabinet/stock",".st-root"],
      ["clients","/cabinet/clients?view=list",".cl-rows"]
    ]) {
      await openTestPage(p,path);
      await check(p,name,selector);
    }
    for(const width of [360,768,1440]){
      await p.setViewportSize({width,height:900});
      const filters=p.getByRole("group",{name:"Сегменты",exact:true});
      const more=filters.getByRole("button",{name:/Ещё/});
      await more.click();
      const final=filters.locator("[data-seg]").last();
      await final.click();
      await filters.getByRole("button",{name:"Свернуть"}).click();
      assert.equal(await final.getAttribute("aria-pressed"),"true");
      assert.ok(await final.isVisible());
      const hidden=await filters.locator("[data-seg]:not(:visible)").count();
      assert.equal((await more.innerText()).trim(),"Ещё "+hidden);
      await filters.locator('[data-seg="all"]').click();
    }
    console.log("PASS Выбранный фильтр виден после сворачивания");
  } finally {await browser.close()}
});
await withAdminBrowser(async ({context})=>{
  const ctx=await context(1440);
  try {
    const p=await ctx.newPage();
    await openTestPage(p,"/admin/sales");
    await check(p,"admin/sales",".adm-sales-stages .board",[360,640,672,740,768,781,782,1093,1440]);
    for(const path of ["billing","product","cabinets"]){
      await openTestPage(p,"/admin/"+path);
      await check(p,"admin/"+path,path==="cabinets"?".dt-tools":".kpi-strip");
    }
  } finally {await ctx.close()}
});
