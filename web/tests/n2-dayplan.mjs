import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";

await withTestCabinet("dayplan-stats", async user => {
  await user.inCabinet(async sql => {
    const [client] = await sql`insert into glow.clients(name) values('Учебная Алия') returning id`;
    const [service] = await sql`insert into glow.services(name,price_sum) values('Учебный курс',1000000) returning id`;
    async function visit(day,time) {
      const [a] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
        values(${client.id},${service.id},${day},${time}) returning id`;
      await sql`select glow.close_appointment(${a.id},gen_random_uuid(),${day},${service.id},1000000,0,null,0,0,'cash',0,'')`;
    }
    await visit("2025-09-10","12:00");
    await sql`select glow.record_payment(${client.id},'2025-11-01',2000000,'transfer','receipt',gen_random_uuid())`;
    await visit("2025-11-19","10:00"); await visit("2025-11-19","14:00");
    const [stats] = await sql`select * from glow.dayplan_visit_stats('2025-11-01','2025-11-30')`;
    assert.deepEqual([stats.visits,stats.clients,stats.returners,stats.prepaid,stats.priced,Number(stats.average_check)],[2,1,1,1,2,1000000]);
    const [empty] = await sql`select * from glow.dayplan_visit_stats('2025-08-01','2025-08-31')`;
    assert.deepEqual([empty.clients,empty.prepaid,empty.average_check],[0,0,null]);
  });
});

const preview = process.env.N2_DAYPLAN_PREVIEW === "1";
const shots = process.env.N2_DAYPLAN_SHOTS;
await withTestCabinet("dayplan", async user => {
  const fixture = await user.inCabinet(async sql => {
    const [clock] = await sql`select glow.business_date()::text as day`;
    const [client, tomorrow, debt, muted] = await sql`insert into glow.clients(name,phone,contraindications)
      values('Учебная Дилноза','','Учебная пометка'),('Учебная Малика','+998000000001',''),
      ('Учебная Лола','+998000000002',''),('Без напоминаний','','') returning id`;
    await sql`update glow.clients set contact_channel='telegram' where id=${tomorrow.id}`;
    const [s] = await sql`insert into glow.services(name,price_sum,minutes) values('Учебная процедура',800000,60) returning id`;
    const [product] = await sql`insert into glow.products(name,unit) values('Учебный раствор','мл') returning id`;
    await sql`insert into glow.service_passports(service_id,product_id,norm_milli) values(${s.id},${product.id},300)`;
    await sql`insert into glow.retention_preferences(client_id,do_not_contact) values(${muted.id},true)`;
    const [visit] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${debt.id},${s.id},glow.business_date(),'00:00') returning id`;
    await sql`select glow.close_appointment(${visit.id},gen_random_uuid(),glow.business_date(),${s.id},800000,0,null,0,500000,'cash',0,'')`;
    const [now] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${client.id},${s.id},glow.business_date(),date_trunc('minute',now() at time zone 'Asia/Tashkent')::time) returning id`;
    const [next] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${tomorrow.id},${s.id},glow.business_date()+1,'11:00'),(${muted.id},${s.id},glow.business_date()+1,'09:00') returning id`;
    return {date:clock.day,now:now.id,next:next.id,tomorrow:tomorrow.id,service:s.id,debt:debt.id};
  });
  await withTestCabinet("dayplan-other", async other => {
    const count = await other.inCabinet(sql=>sql`select count(*)::int as n from glow.appointments where id=${fixture.next}`);
    assert.equal(count[0].n,0);
    await assert.rejects(other.inCabinet(sql=>sql`insert into glow.dayplan_reminders(client_id,appointment_id,scheduled_on,scheduled_at)
      values(${fixture.tomorrow},${fixture.next},glow.business_date()+1,'11:00')`),{code:"23503"});
  });

  const browser = await browserForTest();
  try {
    const context = await browser.newContext({baseURL:base.href,viewport:{width:375,height:812},reducedMotion:"reduce"});
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error=>errors.push(error.message));
    await authenticate(page,user,false);
    const plan = page.locator("#day-plan"), close = page.locator("#day-close");
    if (preview) { await plan.waitFor(); await close.waitFor(); }
    if (await plan.count()) {
      assert.match(await plan.innerText(),/Учебная пометка/);
      const openPlan = plan.locator("details > summary");
      if (await openPlan.count()) await openPlan.click();
      if (preview) assert.match(await plan.innerText(),/Учебный раствор/);
      if (await page.locator("#day-counter").count()) {
        assert.match(await page.locator("#day-counter").innerText(),/800\s000/);
        assert.match(await page.locator("#day-counter").innerText(),/1\s600\s000/);
      }
      assert.equal(await plan.locator('a[href="/cabinet/appointments/'+fixture.now+'"]').count()>=1,true);
      if (preview) {
        assert.match(await plan.innerText(),/300\s000/);
        assert.match(await plan.innerText(),/Купить/);
      }
    }
    if (await close.count()) {
      assert.match(await close.innerText(),/Незакрытые приёмы · 1/);
      assert.equal(await close.getByText("Без напоминаний",{exact:true}).count(),0);
      if (shots) {
        await mkdir(shots,{recursive:true});
        for (const width of [375,1440]) for (const theme of ["light","dark"]) {
          await page.setViewportSize({width,height:width===375?812:900});
          await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
          assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
          if (await plan.count()) await plan.screenshot({path:join(shots,`plan-${width}-${theme}.png`)});
          await close.screenshot({path:join(shots,`close-${width}-${theme}.png`)});
        }
      }
      if (process.env.N2_DAYPLAN_LAYOUT==="1") {
        execFileSync(process.execPath,["tests/n2-layout.mjs"],{stdio:"inherit",env:{...process.env,
          DEMO_CABINET_EMAIL:user.email,DEMO_CABINET_PASSWORD:user.password,
          N2_LAYOUT_PATHS:"/cabinet,/cabinet/analytics?p=12m",N2_LAYOUT_SCOPE:".dayplan"}});
      }
      const form = close.locator("#day-cash");
      async function countCash(counted) {
        if (!await form.evaluate(el=>el.open)) await form.locator("summary").click();
        await form.getByLabel("Наличные на начало дня").fill("0");
        await form.getByLabel("Наличные при пересчёте").fill(String(counted));
        await form.getByRole("button",{name:"Сохранить сверку"}).click();
        await page.waitForFunction(() => !document.querySelector('#day-cash form[aria-busy="true"]'));
        await page.waitForFunction(n=>document.querySelector("#day-cash")?.textContent?.replace(/\s/g,"").includes("пересчёте"+n),String(counted));
      }
      await countCash(490000);
      assert.match(await form.textContent(),/−10\s000/);
      await countCash(500000);
      const reminder = page.locator("#reminder-"+fixture.next);
      if (!await reminder.evaluate(el=>el.open)) await reminder.locator("summary").click();
      assert.match(await reminder.getByText("Открыть черновик").getAttribute("href"),/^(https:\/\/t.me\/|https:\/\/wa.me\/)/);
      await reminder.getByRole("button",{name:"Напоминание обработано"}).click();
      await reminder.waitFor({state:"detached"});
      await page.reload();
      assert.equal(await reminder.count(),0);
      await user.inCabinet(async sql => {
        await sql`update glow.appointments set scheduled_at='11:30' where id=${fixture.next}`;
        await sql`select glow.close_appointment(${fixture.now},gen_random_uuid(),glow.business_date(),${fixture.service},800000,0,null,0,0,'cash',0,'')`;
      });
      await page.reload(); await reminder.waitFor();
      await reminder.locator("summary").click();
      await reminder.getByRole("button",{name:"Напоминание обработано"}).click();
      await close.getByText("Всё закрыто. Вечер ваш.").waitFor();
      await user.inCabinet(sql=>sql`select glow.record_payment(${fixture.debt},glow.business_date(),300000,'cash','receipt',gen_random_uuid())`);
      await page.reload();
      assert.equal(await close.getByText("Всё закрыто. Вечер ваш.").count(),0);
      const [r] = await user.inCabinet(sql=>sql`select (select count(*) from glow.dayplan_reminders)::int as reminders,
        (select count(*) from glow.cash_checks)::int as checks,(select count(*) from glow.payments)::int as payments`);
      assert.deepEqual([r.reminders,r.checks,r.payments],[2,2,2]);
    }
    const planVisible = await plan.count()>0;
    await page.goto("/cabinet/analytics");
    const pulse = page.locator("#cabinet-pulse"), advisor = page.locator("#day-advisor");
    if (preview) { await pulse.waitFor(); await advisor.waitFor(); }
    if (await pulse.count()) {
      for (const title of ["Вернулись","Загрузка часов","С предоплатой","Долги","Средний чек"]) {
        await pulse.getByText(title,{exact:true}).waitFor();
      }
      if (shots) for (const width of [375,1440]) for (const theme of ["light","dark"]) {
        await page.setViewportSize({width,height:width===375?812:900});
        await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
        await pulse.screenshot({path:join(shots,`pulse-${width}-${theme}.png`)});
        if (await advisor.count()) await advisor.screenshot({path:join(shots,`advisor-${width}-${theme}.png`)});
      }
    }
    const otherDate = await user.inCabinet(sql=>sql`select (glow.business_date()+1)::text as tomorrow`);
    await page.goto("/cabinet?day="+otherDate[0].tomorrow);
    assert.equal(new URL(page.url()).pathname,"/cabinet");
    assert.equal(await close.count(),0);
    assert.deepEqual(errors,[]);
    console.log(`План дня: изоляция проверена; рабочие экраны — ${planVisible ? "видны" : "скрыты реестром"}. Проверка пройдена.`);
  } finally { await browser.close(); }
});
