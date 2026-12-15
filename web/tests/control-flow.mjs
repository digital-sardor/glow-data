import { localTLS } from "./local.mjs";
// Реальные мышь/клавиатура Playwright и касания. Изменения — только в локальных временных кабинетах.
import { strict as assert } from "node:assert";
import { mkdir, writeFile } from "node:fs/promises";
import { authenticate, base, browserForTest, openTestPage, query } from "./local.mjs";
import { withLayoutCabinet } from "./helpers/n2-layout-fixture.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

const shots=process.env.CONTROL_SHOTS;
const before=process.env.CONTROL_BASELINE==="1";
const mobile=process.env.TEST_BROWSER==="webkit";
const profiles=mobile
  ? process.env.CONTROL_NARROW==="1" ? [[360,705,"iPhone"],[320,610,"iPhone"]] : [[390,750,"iPhone"]]
  : [[1093,540,"Win32"],[1720,926,"MacIntel"]];
const results=[], issues=[];
if(shots)await mkdir(shots,{recursive:true});
async function prepare(p,[width,height,platform]){
  await p.addInitScript(os=>Object.defineProperty(navigator,"platform",{value:os,configurable:true}),platform);
  p.setDefaultTimeout(7000);
  await p.setViewportSize({width,height});
  p.on("pageerror",error=>issues.push(width+" "+error.name));
}
async function run(p,area,fn){
  const width=p.viewportSize().width;
  const row={area,width,actions:[],checks:[]};
  results.push(row);
  const click=async(target,name)=>{
    await target.waitFor();
    if(mobile)await target.tap();else await target.click();
    row.actions.push(name);
  };
  const fill=async(target,text,label)=>{
    await target.fill(text);
    row.actions.push(label);
  };
  const check=(ok,label)=>{
    row.checks.push({label,passed:!!ok});
    if(!ok)issues.push(width+" "+area+" "+label);
  };
  const capture=async(key)=>{
    if(!shots)return;
    await p.evaluate(()=>document.fonts.ready);
    await p.waitForTimeout(280);
    await p.screenshot({path:shots+"/"+key+"-"+width+".png",animations:"disabled",scale:"css"});
  };
  const open=async(path)=>{
    await openTestPage(p,path);
    await p.waitForLoadState("networkidle");
    await p.locator(".skel:visible").first().waitFor({state:"hidden"});
  };
  try{await fn({open,click,fill,check,capture,width});}
  catch(e){issues.push([width,area,e.name,e.stack?.match(/control-flow.mjs:\d+/)?.[0]].join(" "));console.log("STOP",area,e.message.split("\n")[0].slice(0,155));await capture(area+"-stop").catch(()=>{});}
  console.log(width,area,row.actions.length,"действий",row.checks.length,"проверок",row.checks.filter(c=>!c.passed).map(c=>c.label));
  if(shots)await writeFile(shots+"/report.json",JSON.stringify({results,issues},null,2));
}
const button=(scope,name)=>scope.getByRole("button",{name,exact:typeof name==="string"});
const tab=(scope,name)=>scope.getByRole("tab",{name,exact:true});

await withLayoutCabinet(async(user,id,ids)=>{
  query(`insert into glow.cabinet_prefs(cabinet_id,key,value) values ('${id}','cabinet-tier','pro') on conflict(cabinet_id,key) do update set value=excluded.value`);
  const b=await browserForTest();
  try{
    const init=await b.newPage({baseURL:base.href, ...localTLS(base)});
    await authenticate(init,user,false);
    const cookies=await init.context().cookies();
    for(const profile of profiles){
      const ctx=await b.newContext({baseURL:base.href, ...localTLS(base),locale:"ru-RU",deviceScaleFactor:profile[0]===1093?1.25:1,timezoneId:"Asia/Tashkent",hasTouch:mobile,isMobile:mobile,reducedMotion:"reduce"});
      await ctx.addCookies(cookies);
      const p=await ctx.newPage();
      await prepare(p,profile);
      await run(p,"filters",async({open,click,check,fill,capture})=>{
        await open("/cabinet/clients?view=list");
        const seg=s=>p.locator('.cl-segments [data-seg="'+s+'"]');
        await click(seg("debt"),"Должники");
        const rows=p.locator(".cl-rows .cl-row");
        const name=await rows.first().getAttribute("aria-label");
        const amount=(await rows.first().locator(".cl-bal").innerText()).replace(/\D/g,"");
        const search=p.getByLabel("Поиск клиента");
        await fill(search,name,"Сузить поиск до одного должника");
        await p.waitForFunction(()=>document.querySelectorAll(".cl-row").length===1);
        await capture("debt");
        check((await p.locator(".cl-hint b").innerText()).replace(/\D/g,"")===amount,"Долг совпадает с результатом");
        await click(button(p,"Сбросить всё"),"Сброс поиска и сегмента");
        await click(button(p,"Выбрать несколько"),"Режим выбора");
        await click(rows.first(),"Выбрать строку");
        const picked=p.locator(".cl-bulk-count b");
        check(await picked.innerText()==="1","Выбран один клиент");
        const filter=button(p,/^Фильтры/);
        await click(filter,"Открыть фильтры");
        const sheet=p.getByRole("dialog",{name:"Фильтры"});
        await click(button(sheet,"Есть аванс"),"Указать аванс");
        await capture("filters");
        await click(sheet.locator(".sheet-head button"),"Отменить крестиком");
        await sheet.waitFor({state:"hidden"});
        check(await picked.innerText()==="1" && !new URL(p.url()).searchParams.has("money"),"Закрытие фильтра сохраняет прежнюю выдачу и выбор");
        await click(button(p.locator(".cl-bulk"),"Закончить выбор"),"Выйти из режима выбора");
        await click(filter,"Снова открыть фильтры");
        await click(button(sheet,"Есть долг"),"Фильтр по долгу");
        const show=button(sheet,/^Показать/);
        const count=Number((await show.innerText()).replace(/\D/g,""));
        await click(show,"Применить");
        await sheet.waitFor({state:"hidden"});
        check(count>0 && count===await rows.count(),"Число в подтверждении и списке совпадает");
        await click(button(p,"Сбросить всё"),"Снять фильтры");
        await click(button(p,/^Вид: порядок/),"Открыть вид");
        const display=p.getByRole("dialog",{name:"Вид списка"});
        await click(button(display,"Плотно"),"Уплотнить");
        await click(button(display,"По статусу"),"Сгруппировать");
        await p.keyboard.press("Escape");
        await display.waitFor({state:"hidden"});
        check(!new URL(p.url()).searchParams.has("dense")&&!new URL(p.url()).searchParams.has("group"),"Escape не меняет вид");
        await click(button(p,/^Вид: порядок/),"Вернуться к виду");
        await click(button(display,"Как было"),"По умолчанию");
        await click(button(display,"Готово"),"Применить вид");
        await click(button(p,"Выбрать несколько"),"Массовый выбор");
        await click(rows.first(),"Выбрать клиента");
        await click(rows.nth(1),"Выбрать второго");
        await capture("bulk");
        check(await picked.innerText()==="2","Две строки в выборе");
        check(await rows.evaluateAll(list=>{
          const left=list.map(r=>r.querySelector(".cl-check").getBoundingClientRect().left);
          return Math.max(...left)-Math.min(...left)<1;
        }),"Галочки у всех строк на одной оси");
        const bulk=p.locator(".cl-bulk");
        check(await bulk.evaluate(el=>el.scrollWidth<=el.clientWidth+1 && el.getBoundingClientRect().right<=innerWidth),"Выбор помещается на экране");
        await click(button(p,"Метка"),"Открыть назначение метки");
        await capture("tag");
        await p.keyboard.press("Escape");
        await p.getByRole("dialog").waitFor({state:"hidden"});
        await click(button(bulk,"Все"),"Выбрать весь результат");
        check(Number(await picked.innerText())>=await rows.count(),"Выбраны все страницы");
        await rows.last().evaluate(el=>el.scrollIntoView({block:"end"}));
        await p.waitForTimeout(320);
        check(await rows.last().evaluate(el=>{
          const a=el.getBoundingClientRect(),b=document.querySelector(".cl-bulk").getBoundingClientRect();
          return a.bottom<=b.top+1 || a.right<=b.left;
        }),"Последняя строка выше панели действий");
        await capture("bulk-end");
        await click(button(bulk,"Снять"),"Оставить режим выбора, снять галочки");
        check(await picked.innerText()==="0" && await button(bulk,"Метка").isDisabled(),"Выбор очищен");
        await click(button(bulk,"Закончить выбор"),"Снять общий выбор");
        const group=p.getByRole("group",{name:"Вид списка"});
        for(const view of ["Таблица","Доска","До и после","Карточки"]){
          const target=button(group,view);
          await click(target,view);
          check(await target.getAttribute("aria-pressed")==="true",view);
          if(view==="Таблица" && !mobile) {
            const name=p.getByRole("columnheader",{name:"Клиент",exact:true});
            const direction=await name.getAttribute("aria-sort");
            await click(button(name,"Клиент"),"Развернуть сортировку имён");
            check(await name.getAttribute("aria-sort")!==direction,"Первое нажатие на заголовок меняет порядок");
          }
        }
        await click(filter,"Фильтры в конце листа");
        await click(button(sheet,"Есть фото до и после"),"Отбор по фото");
        await click(show,"Показать с парой фото");
        await sheet.waitFor({state:"hidden"});
        check(new URL(p.url()).searchParams.get("flag")==="photos","Доступен последний блок фильтров");
      });
      await run(p,"import",async({open,click,check,fill,capture,width})=>{
        await open("/cabinet/growth/import");
        const text=p.locator('textarea[name="contacts"]');
        const review=button(p,"Предпросмотр");
        await fill(text,ids.sampleContacts,"Повтор уже загруженных");
        await click(review,"Проверить повторы");
        await p.getByText("Все телефоны уже есть в кабинете").waitFor();
        await capture("import-duplicates");
        await click(button(p,"Исправить список"),"Вернуться к списку");
        check(await text.evaluate(el=>el===document.activeElement && el.selectionEnd>el.selectionStart),"Выделена строка для исправления");
        const invalid="Нет номера";
        await fill(text,ids.sampleContacts.split("\n")[0]+"\n"+invalid+"\nТест импорта +998 90 111 "+String(width).padStart(4,"0"),"Повтор, ошибка и новый контакт");
        await click(review,"Проверить разные строки");
        const change=button(p,"Исправить строку 2");
        await change.waitFor();
        await capture("import-mixed");
        await click(change,"Исправить вторую строку");
        check(await text.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd))===invalid,"Фокус на ошибочной строке");
        await click(button(p,"Добавить клиентов: 1"),"Сохранить только готовую строку");
        await p.getByText("Добавлено клиентов: 1").waitFor();
        check(await text.inputValue()===invalid,"Непринятые строки остаются для исправления");
        await capture("import-saved");
      });
      await run(p,"profile",async({open,click,check,capture,width})=>{
        await open("/cabinet?day="+ids.day);
        await click(button(p,"Профиль и настройки").first(),"Профиль");
        const menu=p.getByRole("dialog",{name:"Профиль",exact:true});
        await menu.waitFor();
        await capture("profile");
        const theme=menu.getByRole("radiogroup",{name:"Тема"});
        const dark=theme.getByRole("radio",{name:"Тёмная"});
        await click(dark,"Тёмная тема");
        check(await dark.getAttribute("aria-checked")==="true","Тема выбрана");
        await capture("profile-dark");
        await dark.press("ArrowRight");
        const auto=theme.getByRole("radio",{name:"Авто"});
        check(await auto.getAttribute("aria-checked")==="true","Стрелка переключает тему");
        await auto.press("Home");
        check(await theme.getByRole("radio",{name:"Светлая"}).getAttribute("aria-checked")==="true","Home возвращает первую тему");
        const leave=button(menu,"Выйти");
        if(width>=1000)check(await leave.evaluate(e=>{
          const r=e.getBoundingClientRect();
          return r.bottom<=innerHeight && e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
        }),"Выход виден без прокрутки");
        await click(leave,"Подтвердить выход");
        await click(button(p.getByRole("dialog"),"Остаться"),"Остаться в кабинете");
        check(await menu.isVisible(),"Возврат в профиль");
        await click(button(menu,"Имя и кабинет"),"Редактировать профиль");
        await click(button(p.getByRole("dialog"),"Отмена"),"Отменить редактирование");
        check(await menu.isVisible(),"Профиль открыт");
        await p.keyboard.press("Escape");
      });
      await run(p,"stock",async({open,click,check,fill,capture})=>{
        await open("/cabinet/stock?view=products");
        const search=p.getByLabel("Поиск по препаратам");
        const group=p.getByRole("group",{name:"Вид склада"});
        for(const view of ["Партии","Сроки","Движения","Препараты"]){
          const target=button(group,view);
          await click(target,view);
          if(view==="Движения")await p.locator(".st-moves").waitFor();
          check(await target.getAttribute("aria-pressed")==="true",view);
          const flt=p.locator(".st-root .cl-segments [data-seg]");
          for(const key of await flt.evaluateAll(nodes=>nodes.map(e=>e.dataset.seg))){
            const control=p.locator('.st-root .cl-segments [data-seg="'+key+'"]');
            await click(control,view+" / "+key);
            check(await control.getAttribute("aria-pressed")==="true",view+" / "+key);
          }
          await click(flt.first(),"Все");
        }
        await fill(search,"Учебный несуществующий препарат","Без совпадений");
        await button(p,"Сбросить отбор").waitFor();
        await capture("stock-empty");
        await click(button(p,"Сбросить отбор"),"Снять отбор");
        await p.locator(".st-card").first().waitFor();
        check(!(await search.inputValue()),"Сброс очищает строку поиска");
      });
      await run(p,"analytics",async({open,click,check,capture})=>{
        await open("/cabinet/analytics?p=12m");
        for(const name of ["Цены","Дни месяца","Часы","Клиенты","Услуги","Месяцы"]){
          const target=tab(p,name);
          await click(target,name);
          const targetId=await target.getAttribute("aria-controls");
          await p.locator("#"+targetId+":visible").waitFor({timeout:2000});
          const pane=p.locator('[role=tabpanel]:visible');
          check(await pane.count()===1 && await target.getAttribute("aria-selected")==="true",name);
          await click(button(pane,"Таблица").first(),"Таблица / "+name);
          check(await pane.locator("table:visible").count()>0,"Таблица "+name);
          await click(button(pane,"График").first(),"График / "+name);
          check(await pane.locator("table:visible").count()===0,"График "+name);
        }
        await capture("charts");
      });
      await ctx.close();
    }
  }finally{await b.close()}
});

await withAdminBrowser(async({context})=>{
 for(const profile of profiles){
  const ctx=await context(profile[0]),p=await ctx.newPage();await prepare(p,profile);
  await run(p,"directory",async({open,click,check,fill,capture})=>{
    await open("/admin/cabinets?set=grant");
    const links=p.locator(".dt .dt-link:visible,.dt .dt-card:visible");
    const firstLink=async()=>await links.first().getAttribute("href");
    const sets=p.getByRole("group",{name:"Наборы"});
    check((await firstLink()).includes("edit=pro"),"Выдать Pro ведёт к настройке");
    await click(button(sets,/^Все\s*\d/),"Перейти ко всем кабинетам");
    check(!(await firstLink()).includes("edit=pro"),"Обычный набор ведёт к обзору");
    await open("/admin/cabinets");
    await click(p.locator(".dt-more-sets > summary"),"Другие наборы");
    await capture("sets");
    await click(button(sets,/Можно выдать Pro/),"Выдача Pro");
    check((await firstLink()).includes("edit=pro"),"Смена набора меняет действие строки");
    check(new URL(p.url()).searchParams.get("set")==="grant","Адрес соответствует выбранному набору");
    await p.reload({waitUntil:"networkidle"});
    check((await firstLink()).includes("edit=pro"),"Выбранный набор восстанавливается");
    await click(button(sets,/^Все\s*\d/),"Все");
    check(!new URL(p.url()).searchParams.has("set"),"Снятый фильтр исчезает из адреса");
    await open("/admin/cabinets");
    const search=p.getByRole("searchbox");
    await fill(search,"Чиланзаре","Поиск по названию");
    await capture("directory-search");
    check(await links.count()>0,"Поиск по названию");
    await search.press("Escape");
    check(await search.inputValue()==="" && await search.evaluate(e=>e===document.activeElement),"Escape очищает поиск и сохраняет фокус");
    await fill(search,"Нет такого кабинета QXZ","Пустой результат");
    await capture("directory-empty");
    check(await links.count()===0,"Пустая выдача");
    await click(button(p,"Очистить поиск"),"Очистить");
    check(await search.inputValue()==="" && await links.count()>0,"Список восстановлен");
    await click(sets.locator(".chip:visible").nth(1),"Молчание");
    await click(sets.locator(".chip:visible").first(),"Все");
    if(await button(p,"Выбрать").isVisible())await click(button(p,"Выбрать"),"Начать выбор");
    const checks=p.locator(".dt-check:visible");
    await click(checks.nth(mobile?0:1),"Выбор строки");
    await click(button(p,"Снять выбор"),"Снять выбор");
    check(!(await p.locator(".dt-bulk").isVisible()),"Выбор снят");
  });
  await run(p,"sales",async({open,click,check,capture})=>{
    await open("/admin/sales");
    const stages=p.getByRole("list",{name:"Лиды по статусам"});
    await stages.waitFor();
    await capture("sales");
    const more=stages.locator("a.board-more").first();
    const column=more.locator("..");
    const label=await column.locator(".board-col-head > span").first().innerText();
    const count=Number(await column.locator(".board-col-head .count").innerText());
    await click(more,"Лиды выбранной стадии");
    await buttonOrLink("Все стадии").waitFor();
    const cells=p.locator(".admin-table tbody tr td:nth-child(4)");
    check(await cells.count()===count && (await cells.allInnerTexts()).every(v=>v===label),"В таблице только нужная стадия");
    check(await p.locator(".admin-table").evaluate(el=>el.scrollWidth<=el.clientWidth+1),"Контакты и действия доступны без прокрутки вправо");
    await capture("sales-filter");
    await click(buttonOrLink("Все стадии"),"Вернуться ко всем");
    await p.waitForURL(url=>url.searchParams.get("view")==="table" && !url.searchParams.has("stage"));
    check(await cells.count()>count,"Открыты все стадии");
    function buttonOrLink(name){return p.getByRole("link",{name,exact:true})}
  });
  await ctx.close();
 }
});
console.log("Итого",results.reduce((n,r)=>n+r.actions.length,0),"действий",results.reduce((n,r)=>n+r.checks.length,0),"проверок",issues);
if(!before)assert.deepEqual(issues,[]);
