import { localTLS } from "./local.mjs";
// Большой вымышленный кабинет, обработка ошибок сети и переход между версиями.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { authenticate,base,browserForTest,query } from "./local.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";

const mobile=process.env.TEST_BROWSER==="webkit";
const shots=process.env.PAGE_SHOTS;
if(shots) await mkdir(shots,{recursive:true});
await withDemoCabinet("pages",async(user,id)=>{
  const insert=(from,to)=>query(`insert into glow.clients(cabinet_id,name,source,tags)
    select '${id}','Учебный '||to_char(n,'FM0000'),'Урок, лето',array['Проверка'] from generate_series(${from},${to}) n`);
  insert(1,525);
  query(`insert into glow.cabinet_prefs (cabinet_id,key,value) values ('${id}','cabinet-tier','pro')
    on conflict(cabinet_id,key) do update set value=excluded.value`);
  const b=await browserForTest();
  try{
    const p=await b.newPage({serviceWorkers:"block",baseURL:base.href, ...localTLS(base),viewport:mobile?{width:390,height:750}:{width:1093,height:540},isMobile:mobile,hasTouch:mobile,locale:"ru-RU"});
    const errors=[];
    p.on("pageerror",e=>errors.push(e.name));
    p.setDefaultTimeout(12000);
    const btn=(scope,name)=>scope.getByRole("button",{name,exact:typeof name==="string"});
    const hit=el=>mobile?el.tap():el.click();
    const capture=async name=>{
      await p.waitForTimeout(240);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(shots)await p.screenshot({path:shots+"/"+name+"-"+p.viewportSize().width+".png"});
    };
    const url="/api/clients/page";
    const endpoint=(page,data)=>page.request.post(url,{data}).catch(error=>{
      throw new Error("Не получен ответ страницы клиентов · "+error.name);
    });
    assert.equal((await endpoint(p,{key:""})).status(),404);
    await authenticate(p,user,false);
    const page=async data=>{
      const r=await endpoint(p,data);
      assert.equal(r.status(),200);
      assert.match(r.headers()["cache-control"],/no-store/);
      return r.json();
    };
    query(`update glow.clients set phone='90 123-45-67', tags=array['Проверка','Группа 837264']
      where cabinet_id='${id}' and name='Учебный 0001'`);
    query(`insert into glow.clients(cabinet_id,name,tags) values
      ('${id}','Ғулом  Қодиров',array['Метка_100%']),
      ('${id}','Шаҳло Ўктамова',array['Ёлка']),
      ('${id}','Ёқуб Чўпон',array['50','12'])`);
    for (const q of ["G’ulom Qodirov","Шаҳло","Oʻktamova","Yoqub","Choʻpon","Метка_100%","5012","ЁЛКА","998901234567","1234567","837264","0525","90","000000000","Uchebniy"]) {
      const search = "q="+encodeURIComponent(q);
      const fast = await page({key:search});
      const reference = await page({key:search+"&group=source"});
      assert.equal(fast.total,reference.total,q);
      if (fast.total < 50) assert.deepEqual(fast.rows.map(r=>r[0]).sort(),reference.rows.map(r=>r[0]).sort(),q);
    }
    const key="q="+encodeURIComponent("Учебный");
    const first=await page({key});
    assert.equal(first.total,525);
    assert.equal(first.rows.length,50);
    assert.equal(first.contacts.length,0);
    const grouped=await page({key:key+"&group=source"});
    assert.equal(grouped.sizes["Урок, лето"],525);
    const tagged=await page({key:new URLSearchParams({src:"Урок%2C лето",tag:"Проверка"}).toString(),preview:true});
    assert.equal(tagged.count,525);
    const reversed=await page({key:key+"&sort=name&dir=desc"});
    assert.equal(reversed.rows[0][1],"Учебный 0525");
    assert.equal(first.counts.all,525);
    assert.equal((await endpoint(p,{key,offset:-100})).status(),400);
    const unique=new Set(first.rows.map(r=>r[0]));
    for(let offset=50;offset<525;offset+=50){
      const next=await page({key,offset,revision:first.revision});
      assert.ok(next.append);
      for(const row of next.rows)unique.add(row[0]);
    }
    assert.equal(unique.size,525);
    const sqlPage=await page({key:""});
    const reference=await page({key:"group=source"});
    const ordered=await page({key:key+"&group=source"});
    assert.deepEqual(first.rows,ordered.rows);
    const reverseNext=await page({key:key+"&sort=name&dir=desc",offset:50,revision:reversed.revision});
    assert.equal(reverseNext.rows[0][1],"Учебный 0475");
    assert.deepEqual(sqlPage.counts,reference.counts);
    assert.equal(sqlPage.balance,reference.balance);
    assert.deepEqual(sqlPage.options,reference.options);
    assert.deepEqual((await page({key,selecting:true})).contacts,(await page({key:key+"&group=source",selecting:true})).contacts);
    const debts=await page({key:"seg=debt"});
    assert.equal(debts.total,5);
    assert.equal(debts.balance,-2350000);
    const gallery=await page({key:"view=gallery"});
    assert.ok(gallery.sizes.gallery>0 && gallery.sizes.gallery<gallery.total);
    assert.equal(gallery.rows.length,gallery.sizes.gallery);
    await withTestCabinet("pages-other",async other=>{
      const second=await b.newPage({baseURL:base.href, ...localTLS(base)});
      await authenticate(second,other,false);
      const foreign=await (await endpoint(second,{key,offset:50,revision:first.revision,selecting:true})).json();
      assert.equal(foreign.total,0);
      assert.equal(foreign.rows.length+foreign.contacts.length,0);
      await second.close();
    });
    console.log("PASS API, полные суммы, пары фото, изоляция, 525 уникальных строк");
    await p.goto("/cabinet/clients?view=list&"+key,{waitUntil:"networkidle"});
    const rows=p.locator(".cl-rows .cl-row");
    const more=btn(p,/^Показать ещё/);
    assert.equal(await rows.count(),50);
    await hit(more);
    await rows.nth(99).waitFor();
    await capture("rows");
    insert(526,526);
    await hit(more);
    await p.getByText(/Список изменился/).waitFor();
    assert.equal(await rows.count(),50);
    const search=p.getByLabel("Поиск клиента");
    // Test the real network transition separately from the intercepted HTTP response below.
    const failedSearch=p.waitForEvent("requestfailed",req=>
      new URL(req.url()).pathname===url && req.method()==="POST" &&
      new URLSearchParams(req.postDataJSON().key).get("q")==="Учебный 0526");
    await p.context().setOffline(true);
    try {
      await Promise.all([failedSearch,search.fill("Учебный 0526")]);
      await btn(p,"Повторить").waitFor();
    } finally {
      await p.context().setOffline(false);
    }
    // The online event retries automatically. A server error needs a manual retry.
    await rows.getByText("Учебный 0526",{exact:true}).waitFor();
    await p.route("**"+url,r=>r.fulfill({status:503,body:""}),{times:1});
    await search.fill("Учебный 0524");
    await hit(btn(p,"Повторить"));
    await rows.getByText("Учебный 0524",{exact:true}).waitFor();
    // A network change can finish before fetch rejects and the retry control mounts.
    // Lose one read without a subsequent "online" event. HTTP 503 above remains manual.
    let interrupted=0;
    await p.route("**"+url,async r=>{
      interrupted++;
      await p.evaluate(()=>window.dispatchEvent(new Event("online")));
      await r.abort("connectionfailed");
    },{times:1});
    await search.fill("Учебный 0523");
    await rows.getByText("Учебный 0523",{exact:true}).waitFor();
    assert.equal(interrupted,1);
    let resets=0;
    await p.route("**"+url,async r=>{
      resets++;
      await r.abort("connectionreset");
    },{times:2});
    await search.fill("Учебный 0522");
    await rows.getByText("Учебный 0522",{exact:true}).waitFor();
    assert.equal(resets,2);
    await search.fill("Учебный 0003");
    await p.waitForTimeout(170);
    await search.fill("Учебный 0525");
    await rows.getByText("Учебный 0525",{exact:true}).waitFor();
    assert.equal(await rows.count(),1);
    await search.fill("Учебный");
    await rows.nth(49).waitFor();
    const views=p.getByRole("group",{name:"Вид списка"});
    await hit(btn(views,"Доска"));
    const lane=p.locator(".cl-lane[data-status=new]");
    await lane.locator(".cl-bcard").nth(49).waitFor();
    await hit(btn(lane,/^Показать ещё/));
    await lane.locator(".cl-bcard").nth(99).waitFor();
    await hit(btn(views,"Таблица"));
    await p.locator(mobile?".cl-ledger-row":".cl-table tbody tr").nth(49).waitFor();
    await hit(btn(p,"Выбрать несколько"));
    const bulk=p.locator(".cl-bulk");
    await hit(btn(bulk,"Все"));
    await bulk.locator("b").filter({hasText:"526"}).waitFor();
    if (mobile) {
      const box=p.locator(".cl-ledger-row .cl-check").first();
      assert.ok(await box.evaluate(el=>{
        const style=getComputedStyle(el);
        return !!el.querySelector("svg") && style.backgroundColor!==style.color && style.backgroundColor===style.borderTopColor;
      }),"Галочка выделенной строки видна на фоне");
    }
    await capture("selection");
    await hit(btn(bulk,"Метка"));
    const sheet=p.getByRole("dialog");
    await sheet.getByLabel("Метка",{exact:true}).fill("Страницы");
    await hit(btn(sheet,"Поставить метку"));
    await sheet.waitFor({state:"hidden"});
    assert.equal(query(`select count(*) from glow.clients where cabinet_id='${id}' and 'Страницы'=any(tags)`),"526");
    assert.deepEqual(errors,[]);
    console.log("PASS Догрузка, смена данных, сбой сети, повтор, поиск, доска и метки у 526 клиентов");
  }finally{await b.close()}
});
