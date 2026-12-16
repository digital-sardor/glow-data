import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { chromium } from "playwright";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";

await isolatedPanel(async({app,owner,fixture,start})=>{
  const session=randomBytes(32).toString("hex"), digest=createHash("sha256").update(session).digest("hex");
  fixture("with o as (insert into admin.owners(email) values ('owner@example.test') returning id) "+
    "insert into admin.sessions select '"+digest+"',id,now()+interval '1 hour' from o");
  const authorized=fn=>owner.begin(async sql=>{
    await sql`select set_config('admin.session_digest',${digest},true)`;
    return fn(sql);
  });
  const change=(op,p)=>authorized(sql=>sql`select admin.change(${op},${sql.json(p)})`);
  const read=(section,cab=null)=>authorized(async sql=>(await sql`select admin.report(${section},${cab}) value`)[0].value);
  const lead=randomUUID(),invitation=randomUUID();
  await change("settings",{invite_only:true,self_tier:false,announcement:"Проверка связи с владельцем"});
  await change("lead",{id:lead,name:"Учебный показ",contact:"lead@example.test",stage:"demo"});
  await change("invitation",{id:invitation,tier:"basic",trial_days:9,valid_until:"2099-01-01",lead_id:lead});
  const code=(await read("sales")).invitations.find(i=>i.id===invitation).code;
  const news=randomUUID();
  await change("news",{id:news,title:"Опубликованная новость",body:"Текст от владельца",published:true});
  await change("news",{id:randomUUID(),title:"Невидимый черновик",body:"Текст черновика",published:false});
  const baseURL=await start();
  const browser=await chromium.launch({channel:"chrome"});
  try {
    const context=await browser.newContext({baseURL,viewport:{width:375,height:812}});
    const page=await context.newPage();
    page.setDefaultTimeout(45000);
    const password=randomBytes(24).toString("hex"), email=randomUUID()+"@example.test";
    await page.goto("/register");
    await page.getByRole("heading",{name:"Регистрация по приглашению"}).waitFor();
    assert.equal(await page.getByLabel("Пароль",{exact:true}).count(),0);
    await page.goto("/register?invite="+code);
    await page.getByLabel("Почта",{exact:true}).fill(email);
    await page.getByLabel("Пароль",{exact:true}).fill(password);
    await page.getByRole("button",{name:"Создать кабинет",exact:true}).click();
    await page.waitForURL("**/welcome");
    await page.getByLabel("Ваше имя").fill("Учебный косметолог");
    await page.getByRole("button",{name:"Открыть кабинет"}).click();
    await page.waitForURL("**/cabinet");
    await page.getByText("Проверка связи с владельцем",{exact:true}).waitFor();
    for (const width of [375,440,768,1440]) {
      await page.setViewportSize({width,height:900});
      for (const theme of ["light","dark"]) {
        await page.evaluate(theme=>{document.documentElement.dataset.theme=theme;},theme);
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
      }
    }
    await page.setViewportSize({width:375,height:812});
    const cab=(await read("sales")).leads.find(l=>l.id===lead).cabinet_id;
    assert.ok(cab);
    const row=await read("cabinet",cab);
    assert.equal(row.status,"trial");assert.equal(row.tier,"basic");
    await page.goto("/cabinet/settings");
    assert.equal(await page.getByRole("radio",{name:/^Pro/}).count(),0);
    await page.goto("/cabinet/growth/new");
    await page.getByText("Опубликованная новость",{exact:true}).waitFor();
    assert.equal(await page.getByText("Невидимый черновик",{exact:true}).count(),0);
    await page.goto("/cabinet/growth/feedback");
    await page.getByRole("textbox",{name:"Сообщение"}).fill("Учебное сообщение в панель");
    await page.getByRole("button",{name:"Сохранить сообщение"}).click();
    await page.getByText("Сообщение сохранено в кабинете.").waitFor();
    assert.equal((await read("messages")).inbox.find(m=>m.cabinet_id===cab).body,"Учебное сообщение в панель");
    const pro = "/cabinet/pro";
    const second = await page.context().newPage();
    await Promise.all([page,second].map(async tab=>{
      await tab.goto(pro,{waitUntil:"networkidle"});
      await tab.getByRole("heading",{name:/Пробный период до/}).waitFor();
      await tab.getByLabel("Тариф для заявки").selectOption("pro");
    }));
    await Promise.all([page,second].map(async tab=>{
      await tab.getByRole("button",{name:"Оставить заявку"}).click();
      await tab.getByText(/Заявка у владельца/).waitFor({timeout:12000});
    }));
    await second.close();
    const applications=(await read("messages")).inbox.filter(m=>m.cabinet_id===cab && m.body.startsWith("Подписка Glow Data"));
    assert.equal(applications.length,1,"две вкладки — одна заявка");
    assert.match(applications[0].body,/Pro$/);
    assert.equal((await read("cabinet",cab)).tier,"basic");
    await change("inbox",{cabinet_id:cab,id:applications[0].id,status:"resolved"});
    await page.reload();
    await page.getByRole("button",{name:"Оставить заявку"}).waitFor();
    await change("flag",{feature:"growthTools",enabled:false});
    await change("flag",{feature:"growthTools",cabinet_id:cab,enabled:true});
    await page.goto("/cabinet/growth/new");
    await page.getByText("Опубликованная новость",{exact:true}).waitFor();
    await change("flag",{feature:"growthTools",cabinet_id:cab,enabled:false});
    const hidden=await page.goto("/cabinet/growth/new");
    assert.ok(hidden.status()===404 || !await page.getByText("Опубликованная новость",{exact:true}).count());
    await page.goto(pro);
    assert.equal(await page.getByRole("button",{name:"Оставить заявку"}).count(),0);
    await change("settings",{downgrade_expired:true});
    await change("subscription",{cabinet_id:cab,tier:"pro",status:"active",paid_until:"2000-01-01"});
    await page.goto("/cabinet/settings");
    await page.getByText("Базовая",{exact:true}).first().waitFor();
    await page.goto(pro);
    await page.getByText("Сейчас доступна базовая версия").waitFor();
    await page.getByRole("heading",{name:/Подписка закончилась/}).waitFor();
    await change("subscription",{cabinet_id:cab,tier:"pro",status:"active",paid_until:"2099-01-01",agreed_price_sum:123456,billing_months:3});
    await page.goto(pro);
    await page.getByText(/123\s456 сум за 3 месяца/).first().waitFor();
    await page.goto("/cabinet/settings");
    await page.getByText("Pro",{exact:true}).first().waitFor();
    const calendarToken=randomBytes(32).toString("hex");
    const calendarDigest=createHash("sha256").update(calendarToken).digest("hex");
    fixture("insert into glow.schedule_calendar_tokens(cabinet_id,digest) values ('"+cab+"','"+calendarDigest+"')");
    const calendar=()=>fetch(baseURL+"/api/schedule/"+calendarToken+".ics");
    assert.equal((await calendar()).status,404);
    await change("flag",{feature:"calendar",cabinet_id:cab,enabled:true});
    assert.equal((await calendar()).status,200);
    await change("block",{cabinet_id:cab,blocked:true});
    assert.equal((await calendar()).status,404);
    await page.goto("/cabinet");
    await page.waitForURL(/\/login(?:\?|$)/);
    const login=async()=>{
      await page.getByLabel("Почта",{exact:true}).fill(email);
      await page.getByLabel("Пароль",{exact:true}).fill(password);
      await page.getByRole("button",{name:"Войти",exact:true}).click();
    };
    await login();
    await page.getByText(/Вход в кабинет приостановлен|Не удалось войти/).waitFor();
    await change("block",{cabinet_id:cab,blocked:false});
    await login();await page.waitForURL("**/cabinet");
    await page.goto("/admin");
    await page.waitForURL("**/admin/login");
    await assert.rejects(change("flag",{feature:"publicBooking",enabled:true}),{code:"P0001"});
    const invite2=randomUUID();
    await change("invitation",{id:invite2,tier:"basic",trial_days:3,valid_until:"2099-01-01"});
    const single=(await read("sales")).invitations.find(i=>i.id===invite2).code;
    const raced=await Promise.allSettled([0,1].map(i=>app`select glow.panel_register(${"race"+i+"@example.test"},'disabled',${single})`));
    assert.equal(raced.filter(r=>r.status==="fulfilled").length,1);
    assert.equal(raced.find(r=>r.status==="rejected").reason.code,"P3101");
    await owner`select admin.record_error('storage')`;
    await app`select glow.panel_error('cabinet','database')`;
    const {errors}=await read("system");
    assert.deepEqual(errors.slice(0,2).map(({area,code})=>({area,code})),[
      {area:"cabinet",code:"database"}, {area:"admin",code:"storage"},
    ]);
    console.log("Chrome 375–1440: приглашение → пробный → Pro, настройки, новости, обратная связь, флажки, истечение, блокировка, выход и календарь. Проверены одновременное погашение кода и сводка ошибок.");
  } finally {await browser.close();}
});
