import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { authenticate, base, browserForTest } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";

const dir = process.env.IDENTITY_SHOTS;
if (dir) await mkdir(dir, { recursive: true });
await withTestCabinet("ready", async user => {
  await user.inCabinet(async sql => {
    await sql`insert into glow.cabinet_prefs (key,value) values ('cabinet-tier','pro') on conflict (cabinet_id,key) do update set value=excluded.value`;
    const [client] = await sql`insert into glow.clients(name) values('Тестовая Алина') returning id`;
    await sql`insert into glow.appointments(client_id,scheduled_on,scheduled_at,duration_minutes)
      values (${client.id},glow.business_date(),'00:00',1)`;
    await sql`insert into glow.payments(client_id,amount_sum) values (${client.id},900000)`;
  });
  const browser = await browserForTest();
  try {
    const ctx=await browser.newContext({baseURL:base.href,viewport:{width:390,height:844},locale:"ru-RU",isMobile:true,hasTouch:true,timezoneId:"Asia/Tashkent"});
    const page=await ctx.newPage();
    page.setDefaultTimeout(9000);
    const guest=await ctx.newPage();
    const background=[];
    guest.on("request",request=>{
      const path=new URL(request.url()).pathname;
      if (path==="/cabinet" || path==="/register") background.push(path);
    });
    await guest.goto("/",{waitUntil:"networkidle"});
    assert.deepEqual(background,[],"Гостевая страница не запрашивает кабинет и регистрацию до клика");
    await guest.getByRole("link",{name:"Открыть кабинет",exact:true}).click();
    await guest.waitForURL(url=>url.pathname==="/login");
    await guest.getByLabel("Почта").waitFor();
    await guest.waitForLoadState("networkidle");
    assert.equal(background.includes("/register"),false,"Вход не загружает регистрацию в фоне");
    await guest.goto("/");
    await guest.getByRole("link",{name:"Создать кабинет",exact:true}).click();
    await guest.waitForURL(url=>url.pathname==="/register");
    await guest.getByRole("link",{name:/Войти/}).click();
    await guest.waitForURL(url=>url.pathname==="/login");
    await guest.getByRole("link",{name:"Создать кабинет",exact:true}).click();
    await guest.waitForURL(url=>url.pathname==="/register");
    await guest.close();
    console.log("PASS Оба перехода с главной работают без фоновых запросов");
    await authenticate(page,user,false);
    const results=[];
    for (const theme of ["light","dark"]) {
      await page.evaluate(t=>localStorage.setItem("glow-theme",t),theme);
      await page.goto("/cabinet");
      const button=page.locator(".alert-row .btn-primary").filter({hasText:"Закрыть приём"});
      await page.locator("#day-plan").waitFor();
      if (!await button.count()) {
        const [clock]=await user.inCabinet(sql=>sql`select to_char(now() at time zone 'Asia/Tashkent','HH24:MI') as t`);
        assert.equal(clock.t,"00:00");
        continue;
      }
      await page.evaluate(()=>document.fonts.ready);
      if (dir) await page.screenshot({path:dir+"/action-"+theme+".png",animations:"disabled"});
      const ratio = await button.evaluate(el=>{
        const style=getComputedStyle(el);
        const luma=color=>color.match(/\d+/g).slice(0,3).map(n=>Number(n)/255)
          .map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
        const a=luma(style.color),b=luma(style.backgroundColor);
        return (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
      });
      console.log(theme,"контраст кнопки",ratio.toFixed(2));
      results.push(ratio>=4.5);
    }

    // Задерживаем только скрипты этой страницы. Первый доступный клик должен сработать.
    for (const path of ["/cabinet/finances","/cabinet/analytics"]) {
      const cold=await ctx.newPage();
      cold.setDefaultTimeout(7000);
      const start=Date.now();
      await cold.route("**/_next/static/**/*.js*",async route=>{
        await new Promise(resolve=>setTimeout(resolve,Math.max(0, start+1400-Date.now())));
        await route.continue();
      });
      await cold.goto(path,{waitUntil:"commit"});
      const trigger = cold.locator(".period-trigger");
      await trigger.waitFor();
      const visible=Date.now()-start;
      await trigger.tap();
      const tap=Date.now()-start;
      const form=cold.getByRole("dialog",{name:"Период и сравнение"});
      const opened = await form.waitFor({timeout:3700}).then(()=>true,()=>false);
      console.log(path,{visible,tap,opened});
      results.push(opened);
      if (opened) {
        await form.getByLabel("Период с").fill("");
        await form.getByRole("alert").first().waitFor();
        await form.getByRole("button",{name:"Отмена",exact:true}).click();
        await form.waitFor({state:"hidden"});
      }
      await cold.close();
    }
    assert.ok(results.every(Boolean));
  } finally { await browser.close(); }
});
