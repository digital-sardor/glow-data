import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";

const qa = process.env.TEST_PROFIT_PREVIEW === "1";
const monthUrl = "/cabinet/finances?p=custom&from=2025-11-01&to=2025-11-30";
await withTestCabinet("profit", async user => {
  const fixture = await user.inCabinet(async sql => {
    const [client] = await sql`insert into glow.clients(name) values('Учебная клиентка') returning id`;
    const [service] = await sql`insert into glow.services(name,minutes,price_sum) values('Процедура курса',60,1000000) returning id`;
    const [app] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${client.id},${service.id},'2025-11-19','10:00') returning id`;
    const [product] = await sql`insert into glow.products(name,unit) values('Учебный препарат','шт.') returning id`;
    const [batch] = await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
      values(${product.id},'B','2030-11-10',500000) returning id`;
    await sql`select glow.move_stock(${batch.id},'2025-11-10',5)`;
    const [visit] = await sql`select * from glow.close_appointment(${app.id},gen_random_uuid(),'2025-11-19',
      ${service.id},1000000,0,${batch.id},1,500000,'cash',0,'')`;
    await sql`insert into glow.schedule_week(weekday,starts_at,ends_at) values(3,'09:00','18:00')`;
    await sql`insert into glow.schedule_exceptions(starts_on,ends_on,kind) values('2025-11-13','2025-11-13','off')`;
    await sql`insert into glow.expense_rules(category,amount_sum,fixed,cadence,starts_on,stopped_on)
      values('Аренда',50000,true,'workday','2025-11-01','2025-12-01'),
      ('Связь',30000,true,'monthly','2025-10-31','2025-12-01')`;
    const [once] = await sql`insert into glow.expenses(category,amount_sum,recorded_on) values('Разовый',70000,'2025-11-01') returning id`;
    return { entry:once.id,client:client.id,visit:visit.visit_id,appointment:app.id,service:service.id,product:product.id,batch:batch.id };
  });
  const post = sql => sql`select glow.post_expenses('2025-11-01',array['2025-11-06','2025-11-20','2025-11-27']::date[],'2025-11-30')`;
  await Promise.all([user.inCabinet(post),user.inCabinet(post)]);
  const cancel = sql => sql`select glow.reverse_expense(${fixture.entry},'2025-11-05') as id`;
  const reversals = await Promise.all([user.inCabinet(cancel),user.inCabinet(cancel)]);
  assert.equal(reversals[0][0].id,reversals[1][0].id);
  await user.inCabinet(async sql => {
    const [r] = await sql`select count(*)::int as n,sum(amount_sum)::text as total from glow.expenses`;
    assert.deepEqual([r.n,r.total],[6,"180000"]);
    const [totals] = await sql`select * from glow.finance_totals('2025-11-01','2025-11-30',null)`;
    assert.equal(Number(totals.after_costs)-Number(r.total),320000);
    await sql`insert into glow.profit_goals(month,target_sum) values('2025-11-01',1200000)`;
  });
  for (const op of ["update","delete"]) await assert.rejects(user.inCabinet(sql => op==="update" ?
    sql`update glow.expenses set amount_sum=1 where id=${fixture.entry}` :
    sql`delete from glow.expenses where id=${fixture.entry}`), {code:"42501"});
  await withTestCabinet("profit-other",async other=>{
    assert.equal((await other.inCabinet(sql=>sql`select * from glow.expenses`)).length,0);
    await assert.rejects(other.inCabinet(cancel),{code:"P0001"});
  });
  console.log("Расходы: короткий месяц, аренда за три дня, повторные запросы, обратные записи, прибыль и изоляция прошли.");

  const browser = await browserForTest();
  try {
    const context=await browser.newContext({baseURL:base.href,viewport:{width:375,height:812}, reducedMotion:"reduce"});
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await authenticate(page,user,false);
    await page.goto("/cabinet/settings");
    if (qa || await page.locator("#expenses").count()) {
      await page.locator("#expenses summary").filter({hasText:"Добавить расход"}).click();
      await page.getByLabel("Категория",{exact:true}).fill("Учебная связь");
      await page.getByLabel("Сумма расхода").fill("10000");
      await page.getByRole("button",{name:"Сохранить расход",exact:true}).click();
      await page.getByText("Учебная связь",{exact:true}).first().waitFor({state:"attached"});
    }
    await page.goto(monthUrl);
    if (qa || await page.locator("#profit").count()) {
      const profit=page.locator("#profit");
      assert.match(await profit.innerText(),/320\s*(000|тыс)/);
      assert.match(await profit.innerText(),/60\s*000/);
      await profit.getByText("Доход в час по услугам",{exact:true}).click();
      assert.match(await profit.innerText(),/500\s*000/);
      assert.match(await page.locator("#income-goal").innerText(),/200\s*000/);
      for (const width of [375,1440]) for (const theme of ["light","dark"]) {
        await page.setViewportSize({width,height:900});
        await page.evaluate(t=>localStorage.setItem("glow-theme",t),theme);
        for (const [path,selector] of [[monthUrl,"#profit"],["/cabinet/settings","#expenses"]]) {
          await page.goto(path);
          const block=page.locator(selector);
          await block.scrollIntoViewIfNeeded();
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          if (process.env.TEST_SCREENSHOT_DIR) {
            await mkdir(process.env.TEST_SCREENSHOT_DIR,{recursive:true});
            await block.screenshot({path:join(process.env.TEST_SCREENSHOT_DIR,selector.slice(1)+"-"+width+"-"+theme+".png")});
          }
        }
      }
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
  if (process.env.TEST_PROFIT_LAYOUT==="1") execFileSync(process.execPath,["tests/n2-layout.mjs"],{stdio:"inherit",env:{
    ...process.env,DEMO_CABINET_EMAIL:user.email,DEMO_CABINET_PASSWORD:user.password,
    N2_LAYOUT_PATHS:"/cabinet/settings,"+monthUrl,
  }});
});
