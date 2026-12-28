import assert from "node:assert/strict";
import { authenticate, base, browserForTest } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";

await withTestCabinet("receipt", async user => {
  const [old] = await user.inCabinet(async sql => {
    const [c] = await sql`insert into glow.clients(name) values ('Учебная карточка') returning id`;
    return sql`insert into glow.appointments(client_id,scheduled_on,scheduled_at)
      values (${c.id},glow.business_date(),'08:00') returning id`;
  });
  const browser = await browserForTest();
  try {
    const page = await browser.newPage({baseURL:base.href,serviceWorkers:"block",locale:"ru-RU",timezoneId:"Asia/Tashkent"});
    page.setDefaultTimeout(10000);
    await authenticate(page,user,false);
    const last="/cabinet?booked="+old.id;
    await page.goto(last+"#quick-appointment");
    const dialog=page.getByRole("dialog",{name:"Записать клиента"});
    await dialog.getByLabel("Клиент",{exact:true}).fill("Тестовая запись");
    await dialog.locator('[name="time"]').fill("11:00");
    const submit = dialog.getByRole("button",{name:"Записать",exact:true});
    const filter = url=>url.pathname==="/cabinet";
    let release,intercepted=0;
    const paused = new Promise(resolve=>{ release=resolve; });
    const interrupt = async route=>{
      if (route.request().method()!=="POST") return route.continue();
      intercepted++;
      await paused;
      return route.abort().catch(()=>{});
    };
    await page.route(filter,interrupt);
    const sent=page.waitForRequest(r=>r.method()==="POST" && new URL(r.url()).pathname==="/cabinet");
    await submit.click();
    await sent;
    await dialog.locator('form[aria-busy="true"]').waitFor();
    const locked=await dialog.locator("form").evaluate(el=>el.inert);
    const early = await page.evaluate(()=>sessionStorage.getItem("glow-toast")!==null);
    console.log("Подтверждение записано до ответа сервера",early);
    try {
      await page.reload({waitUntil:"domcontentloaded"});
      await page.getByRole("dialog",{name:"Записать клиента"}).waitFor();
      await page.waitForTimeout(450);
      const stale=await page.locator("[data-sonner-toast]").filter({hasText:"Тестовая запись"}).count();
      console.log("Запрос в пути, поля заблокированы",locked,"Ложное подтверждение после обновления",stale);
      assert.equal(intercepted,1,"Тест обязан перехватить POST до ответа");
      assert.equal(stale,0,"Нельзя показывать успех и отменять старую запись без ответа сервера");
      assert.ok(locked);
      assert.equal(early,false);
    } finally { release(); await page.unroute(filter,interrupt); }
    await dialog.getByLabel("Клиент",{exact:true}).fill("Тестовая запись");
    await dialog.locator('[name="time"]').fill("11:00");
    await submit.click();
    await page.waitForURL(url=>url.searchParams.get("booked") && url.searchParams.get("booked")!==old.id);
    await page.locator("[data-sonner-toast]").filter({hasText:"Тестовая запись"}).getByRole("button",{name:"Отменить"}).click();
    await page.getByRole("heading",{name:"Запись отменена",exact:true}).waitFor();
    const rows=await user.inCabinet(sql=>sql`select id,status from glow.appointments order by scheduled_at`);
    assert.equal(rows.length,2);
    assert.equal(rows[0].id,old.id);
    assert.equal(rows[0].status,"booked");
    assert.equal(rows[1].status,"cancelled");
    console.log("PASS Отменена только новая подтверждённая запись");
  } finally { await browser.close(); }
});
