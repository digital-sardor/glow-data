import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { authenticate, base, browserForTest } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { shiftMonths, validDate, readPeriod, compareRange, length } from "../lib/periods.ts";
import { addDays as ownerDay, subscriptionEnd } from "../features/admin/model.ts";

const failed=[];
const check = (label,ok) => {console.log(ok?"PASS":"FAIL",label); if(!ok)failed.push(label)};
const dir = process.env.EDGE_SHOTS;
if(dir)await mkdir(dir,{recursive:true});
async function shot(page,label) {
  if(!dir)return;
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(320);
  await page.screenshot({path:dir+"/"+label+".png",animations:"disabled"});
}
const safely = fn=>{try{return fn()}catch{return false}};
const dateCases=["2026-00-01","2026-12-99","2026-02-29","2026-04-31","0000-01-01"];
check("Некорректные даты дают ошибку ввода", safely(()=>dateCases.every(d=> !validDate(d) &&
  !readPeriod({p:"custom",from:d,to:"2026-12-12"},"2026-12-12","2025-01-01").state)));
const mismatches=[];
for(let year=2023;year<=2028;year++){
  for(let month=1;month<=12;month++){
    const end=new Date(Date.UTC(year,month,0)).toISOString().slice(0,10);
    for(const offset of [-12,-3,-1,1,12]){
      const r=shiftMonths({from:end,to:end},offset);
      if(r.from!==r.to)mismatches.push([end,offset]);
    }
  }
}
console.log("single-day mismatches",mismatches.length);
check("Конец месяца остаётся одним днём",!mismatches.length);
const prev=compareRange({preset:"last-month",from:"2024-02-01",to:"2024-02-29",compare:"prev"});
check("Полный февраль сравнивается с полным январём",length(prev)===31);
check("Местный день регистрации после полуночи Ташкента",ownerDay("2026-11-30T19:05:00Z",0)==="2026-12-01");
check("Продление на остаток срока, февраль и високосный год",
  subscriptionEnd("2025-01-10","2025-01-31",1)==="2025-02-28" &&
  subscriptionEnd("2024-02-29",null,12)==="2025-02-28" &&
  subscriptionEnd("2024-01-31","2023-12-01",1)==="2024-02-29");
await withTestCabinet("edges",async user=>{
  await user.inCabinet(async sql=>{
    await sql`insert into glow.cabinet_prefs (key,value) values('cabinet-tier','pro') on conflict(cabinet_id,key) do update set value=excluded.value`;
    await sql`insert into glow.expenses(category,amount_sum,recorded_on) values('Учебная аренда',150000,'2025-12-19')`;
  });
  const browser=await browserForTest();
  try {
    const ctx=await browser.newContext({baseURL:base.href,viewport:{width:1440,height:940},timezoneId:"Asia/Tashkent",locale:"ru-RU"});
    const page=await ctx.newPage(), errors=[];
    page.on("pageerror",e=>errors.push(e.name));
    const report=(path,from,to)=>`/cabinet/${path}?p=custom&from=${from}&to=${to}&cmp=prev`;
    await authenticate(page,user,false);
    await page.goto(report("finances","2025-12-01","2025-12-31"));
    await page.locator(".kpi-block:visible, .empty:visible, #profit:visible").first().waitFor();
    const planning=page.getByRole("tab",{name:"Планирование"});
    if(await planning.isVisible())await planning.click();
    await shot(page,"expenses");
    check("Месяц с одним расходом показывает убыток",await page.locator("#profit [data-result=loss]").count()===1);
    await user.inCabinet(async sql=>{
      const [c]=await sql`insert into glow.clients(name) values('Учебная клиентка') returning id`;
      const [s]=await sql`insert into glow.services(name,price_sum) values('Учебная услуга',1000000) returning id`;
      const [a]=await sql`insert into glow.appointments(client_id, service_id, scheduled_on, scheduled_at) values(${c.id},${s.id},'2026-01-31','11:00') returning id`;
      const [visit]=await sql`select * from glow.close_appointment(${a.id},gen_random_uuid(),'2026-01-31',${s.id},1000000,0,null,0,500000,'cash',0,'')`;
      const [charge]=await sql`select id from glow.charges where visit_id=${visit.visit_id}`;
      await sql`select glow.reverse_entry('charges',${charge.id},'2026-02-01')`;
      await sql`select glow.record_payment(${c.id},'2026-02-02',100000,'cash','refund',gen_random_uuid())`;
    });
    for(const [label,from,to] of [["january","2026-01-01","2026-01-31"],["february","2026-02-01","2026-02-28"]]){
      await page.goto(report("finances",from,to));
      await page.locator(".kpi-block").waitFor();
      const number=async id=>Number((await page.getByTestId(id).textContent()).replaceAll("−","-").replace(/[^\d-]/g,""));
      const amounts=await Promise.all(["cash","revenue","period-debt","period-advance"].map(number));
      check("Касса, начисления и остатки · "+label,amounts.join(",")===(label==="january"?"500000,1000000,500000,0":"-100000,-1000000,0,400000"));
      await page.goto(report("analytics",from,to));
      await page.locator(".an-answers:visible, .empty:visible, .an-adjustments:visible").first().waitFor();
      await shot(page,label);
      if(label==="january"){
        const panel=page.locator("#panel-months");
        await panel.locator(".chart-stage").first().waitFor();
        const labels=await panel.locator(".chart-axis").first().locator('text[text-anchor="end"]').allTextContents();
        check("На шкале визитов только целые деления",labels.length>=2 && labels.every(x=>/^\d+$/.test(x)));
        await panel.getByRole("button",{name:"Таблица"}).click();
        const columns=await panel.locator('[data-date="2026-01-31"] td').allTextContents();
        check("Итог 31 января отдельно от кассы",columns.slice(1).map(cell=>cell.replace(/\D/g,"")).join(",")==="1,1,1000000,500000");
        await panel.getByRole("button",{name:"График"}).click();
      }
      if(label==="january")check("Февральская отмена не обнуляет средний чек на конец января",
        /1\s*000\s*000/.test(await page.locator(".an-answer").nth(1).locator("p").innerText()));
      if(label==="february")check("Видно исправление, даже если визитов в месяце нет",/−1\s*000\s*000/.test(await page.locator("#content").innerText()));
    }
    await page.goto(report("finances","2026-01-01","2026-01-31"));
    const open=()=>page.getByRole("button",{name:/Изменить период/}).click();
    await open();
    const dialog=page.getByRole("dialog",{name:"Период и сравнение"});
    const date=dialog.getByLabel("Период с");
    await date.fill("");
    await page.waitForTimeout(200);
    check("Удаление даты при включённом сравнении не ломает календарь",!errors.length && await dialog.isVisible());
    if(await date.isVisible()){
      await date.pressSequentially("01012026");
      check("Восемь цифр с клавиатуры превращаются в ДД.ММ.ГГГГ",await date.inputValue()==="01.01.2026");
      await date.fill("01.01.2026");
      const target=dialog.locator('[data-day="2026-01-31"]');
      if(await target.count()){
        await target.focus(); await target.press("PageDown");await page.waitForTimeout(170);
        check("PageDown с 31 января попадает в февраль",await page.evaluate(()=>document.activeElement?.getAttribute("data-day")==="2026-02-28"));
      }
      await date.fill("31.13.2026");
      await page.waitForTimeout(200);
      check("Несуществующий месяц оставляет форму открытой",await dialog.isVisible() && await dialog.getByRole("button",{name:"Применить"}).isDisabled());
    }
    await page.goto(report("finances","2026-01-01","2026-01-31"));
    await open();
    await dialog.getByRole("button",{name:"Всё время",exact:true}).click();
    check("Всё время не обещает несуществующего сравнения",await dialog.getByRole("switch").getAttribute("aria-checked")==="false");
    await dialog.getByRole("button",{name:"Отмена",exact:true}).click();
    await page.route("**/api/prefs",async route=>{
      const body=route.request().postDataJSON();
      if(body.key==="period:finances" && body.value.includes("last-month")) await new Promise(done=>setTimeout(done,600));
      await route.continue();
    });
    await open();
    await dialog.getByRole("button",{name:"Прошлый месяц"}).click();
    await dialog.getByRole("button",{name:"Применить"}).click();
    await page.waitForURL(url=>url.searchParams.get("p")==="last-month");
    const [preference]=await user.inCabinet(sql=>sql`select value from glow.cabinet_prefs where key='period:finances'`);
    check("Период записан к моменту перехода даже при медленном ответе",preference?.value.includes("last-month"));
    await page.unroute("**/api/prefs");
    await user.inCabinet(async sql=>{
      const [c] = await sql`select id from glow.clients limit 1`;
      await sql`select glow.record_payment(${c.id},'2026-03-01',10000,'card','receipt',gen_random_uuid()) from generate_series(1,31)`;
      const [refund]=await sql`select glow.record_payment(${c.id},'2026-03-01',30000,'cash','refund',gen_random_uuid()) as id`;
      await sql`select glow.reverse_entry('payments',${refund.id},'2026-03-01')`;
    });
    const operations=report("finances","2026-03-01","2026-03-31")+"&ops=";
    await page.goto(operations+"1#operations");
    const ledger=page.locator("#operations");
    await ledger.locator(".payment-entry").first().waitFor();
    const dayTotal=async()=>ledger.locator(".payment-day b").first().innerText();
    check("Итог дня включает и другие страницы",/310\s*000/.test(await dayTotal()) && await ledger.locator(".payment-entry").count()===30);
    const total=async()=>Number((await ledger.locator("tfoot .payment-value").innerText()).replace("−","-").replace(/[^\d-]/g,""));
    const firstAmount=await total();
    await ledger.getByRole("link",{name:"Далее"}).click();
    await ledger.getByText(/страница 2 из 2/).waitFor();
    check("Итоги двух страниц сходятся с кассой",firstAmount+await total()===310000 && /310\s*000/.test(await dayTotal()));
    await page.goto(operations+"999#operations");
    await ledger.locator(".payment-entry").first().waitFor();
    check("Устаревшая ссылка ведёт на последнюю непустую страницу",await ledger.locator(".payment-entry").count()===3);
    await page.setViewportSize({width:390,height:844});
    await ledger.scrollIntoViewIfNeeded();
    await shot(page,"payments-mobile");
    check("Нет исключений браузера",!errors.length);
  } finally {await browser.close()}
});
assert.deepEqual(failed,[]);
