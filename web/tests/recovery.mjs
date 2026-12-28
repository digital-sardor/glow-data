import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { authenticate, base, browserForTest } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

const dir = process.env.RECOVERY_SHOTS;
if (dir) await mkdir(dir, { recursive: true });
const failures = [];
const check = (label, ok) => { console.log(ok ? "PASS" : "FAIL", label); if (!ok) failures.push(label); };
const capture = async (page, name) => {
  if (dir) await page.screenshot({ path: dir + "/" + name + ".png", animations: "disabled" });
};
await withTestCabinet("recovery", async user => {
  const ids = await user.inCabinet(async sql => {
    await sql`insert into glow.cabinet_prefs (key,value) values ('cabinet-tier','pro') on conflict (cabinet_id,key) do update set value=excluded.value`;
    const [c] = await sql`insert into glow.clients(name) values('Вымышленная клиентка') returning id`;
    const [s] = await sql`insert into glow.services(name, price_sum) values('Учебная процедура', 900000) returning id`;
    return sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      select ${c.id}, ${s.id},glow.business_date(),t::time from unnest(array['09:00','11:00','13:00','17:00']) as t returning id`;
  });
  const browser = await browserForTest();
  try {
    const ctx = await browser.newContext({baseURL:base.href,viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:"ru-RU",timezoneId:"Asia/Tashkent"});
    const a = await ctx.newPage();
    await authenticate(a,user,false);
    await a.goto("/cabinet");
    await a.locator('a[href="#quick-appointment"]:visible').first().click();
    const sheet = a.getByRole("dialog",{name:"Записать клиента"});
    await sheet.waitFor();
    await sheet.getByLabel("Клиент",{exact:true}).fill("Вымышленная");
    await a.waitForTimeout(430);
    if (browser.browserType().name() === "chromium") {
      const cdp = await ctx.newCDPSession(a);
      const head = await sheet.locator(".sheet-head").boundingBox();
      for(const [type,y] of [["touchStart",0],["touchMove",125],["touchMove",310],["touchCancel",0]]) {
        await cdp.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchCancel"?[]:[{x:150,y:head.y+20+y}]});
      }
      await a.waitForTimeout(400);
      check("Отмена жеста сохраняет лист и введённое имя", await sheet.isVisible() &&
        await sheet.getByLabel("Клиент",{exact:true}).inputValue()==="Вымышленная");
    }
    await a.goto("/cabinet");
    await a.keyboard.press("Control+k");
    const dialog = a.getByRole("dialog",{name:"Поиск по кабинету"});
    const input = dialog.getByRole("searchbox");
    await input.fill("Аналитика");
    await a.waitForTimeout(550);
    check("Поиск находит аналитику", await dialog.getByRole("link",{name:"Аналитика"}).count()===1);
    await capture(a,"search");
    await input.press("ArrowDown");
    await input.press("Enter");
    await a.waitForTimeout(650);
    check("Enter открывает выбранный раздел",new URL(a.url()).pathname==="/cabinet/analytics");

    await a.goto("/cabinet/clients");
    const cLink = a.locator(".cl-row").first();
    await cLink.waitFor();
    await cLink.click();
    const history = a.getByRole("tab",{name:/История/});
    await history.click();
    for (const width of [1366, 390]) {
      await a.setViewportSize({ width, height: 844 });
      await a.evaluate(()=>document.fonts.ready);
      await a.waitForTimeout(320);
      check("Подчёркивание вкладки после смены ширины " + width, await history.evaluate(el => {
        const bar = el.parentElement, style = getComputedStyle(bar);
        return Math.abs(parseFloat(style.getPropertyValue("--x")) - el.offsetLeft) <= 1 &&
          Math.abs(Number(style.getPropertyValue("--ws")) - el.offsetWidth) <= 1;
      }));
    }
    const b=await ctx.newPage();
    const url=i=>"/cabinet/appointments/"+ids[i].id;
    const amount=p=>p.getByLabel("Получено сейчас, сум");
    const close=p=>p.getByRole("button",{name:"Завершить",exact:true});
    const saved=()=>a.evaluate(key=>localStorage.getItem(key),
      "glow-close-draft:"+user.id+":"+ids[0].id);
    await a.goto(url(0));
    await amount(a).fill("300000");
    await a.waitForTimeout(140);
    await b.goto(url(0));
    await b.getByText(/Вернули несохранённые/).waitFor();
    await amount(b).fill("450000");
    await a.waitForTimeout(180);
    const beforeConflict=await saved();
    check("Черновик закрыт",!!beforeConflict && !beforeConflict.includes("450000") && !!JSON.parse(beforeConflict).payload);
    await amount(a).fill("500000");
    await a.waitForTimeout(180);
    check("Другая вкладка не затирает более новый черновик",await saved()===beforeConflict);
    await a.locator(".close-total").scrollIntoViewIfNeeded();
    await capture(a,"tabs");
    const reload=a.getByRole("button",{name:"Загрузить изменения"});
    if(await reload.isVisible()){
      await reload.click();
      await a.waitForFunction(()=>document.querySelector('#finish input[name="received"]')?.value==="450000");
      check("Явное восстановление другой версии", (await amount(a).inputValue()).replace(/\s/g,"")==="450000");
    }
    await b.close();
    await a.goto(url(1));
    await amount(a).fill("400000");
    await amount(a).fill("1..500");
    check("Некорректная группировка не становится платежом", !(await amount(a).evaluate(el=>el.validity.valid)));
    await amount(a).fill("400000");
    await amount(a).fill("10000000000");
    await a.reload();
    check("Превышение лимита не возвращает старую сумму после перезагрузки",
      (await amount(a).inputValue()).replace(/\s/g,"")!=="400000");
    await amount(a).fill("400000");
    await user.inCabinet(sql=>sql`update glow.appointments set scheduled_at='15:00' where id=${ids[1].id}`);
    await close(a).click();
    await a.locator("#finish [role=alert], .receipt-hero").first().waitFor();
    const visits=async i=>user.inCabinet(sql=>sql`select id from glow.visits where appointment_id=${ids[i].id}`);
    check("Перенос в другом окне обнаружен до закрытия", (await visits(1)).length===0);
    await capture(a,"moved");

    await a.goto(url(3));
    await amount(a).fill("300000");
    await user.inCabinet(sql=>sql`select glow.record_payment(client_id,glow.business_date(),100000,'cash','receipt',gen_random_uuid(),null,'')
      from glow.appointments where id=${ids[3].id}`);
    await close(a).click();
    await a.getByText(/Баланс клиента изменился/).waitFor();
    check("Новый платёж из другой вкладки учитывается до закрытия", (await visits(3)).length===0);
    await a.reload();
    await a.getByText(/Вернули несохранённые/).waitFor();
    check("Сумма восстановлена после обновления баланса", (await amount(a).inputValue()).replace(/\s/g,"")==="300000");
    await a.goto(url(2));
    // Независимая сессия хранения проверяет серверный повтор даже без события storage.
    const otherDevice = await browser.newContext({baseURL:base.href,storageState:{cookies:await ctx.cookies(),origins:[]}});
    const oldTab=await otherDevice.newPage();
    await oldTab.goto(url(2));
    await amount(oldTab).fill("700000");
    await amount(a).fill("500000");
    await a.route(url(2), async route=>{
      if (route.request().method()!=="POST") return route.continue();
      await route.fetch();
      await route.abort("failed");
    });
    await close(a).click();
    await a.locator("#finish [role=alert]").first().waitFor();
    await capture(a,"response-lost");
    await a.unroute(url(2));
    check("Потерян ответ после проведения операции", (await visits(2)).length===1);
    await close(a).click();
    await a.getByRole("heading",{name:"Приём завершён"}).waitFor();
    await close(oldTab).click();
    await oldTab.getByRole("heading",{name:"Приём завершён"}).waitFor();
    check("Устаревшая вкладка видит сохранённую сумму", /500\s*000/.test(await oldTab.getByTestId("received-now").innerText()));
    await otherDevice.close();
    const [receipt]=await user.inCabinet(sql=>sql`select count(*)::int n, sum(p.amount_sum)::int amount
      from glow.payments p join glow.visits v on v.id=p.visit_id where v.appointment_id=${ids[2].id}`);
    check("После повтора один платёж на исходную сумму",receipt.n===1 && receipt.amount===500000);
  } finally { await browser.close(); }
});
await withAdminBrowser(async ({context,report})=>{
  const ctx=await context(1440);
  const page=await ctx.newPage();
  const rows=await report("cabinets");
  const name = rows.find(r=>r.cabinet_title?.length>3)?.cabinet_title;
  if(name){
    await page.goto("/admin");
    await page.keyboard.press("Control+k");
    const dialog=page.getByRole("dialog",{name:"Поиск и действия"});
    const field=dialog.getByRole("combobox");
    await field.fill(name);
    const hits=dialog.locator('a[href*="/admin/cabinets/"]');
    await hits.first().waitFor();
    await field.fill("неизвестный запрос");
    check("Панель сразу скрывает результаты предыдущего запроса",await hits.count()===0);
    await page.waitForTimeout(550);
    await capture(page,"owner-search");
  }
  await ctx.close();
});
assert.deepEqual(failures, []);
