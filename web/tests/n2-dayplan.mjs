import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest } from "./local.mjs";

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
      assert.match(await plan.innerText(),/Учебный раствор/);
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
          N2_LAYOUT_PATHS:"/cabinet",N2_LAYOUT_SCOPE:".dayplan"}});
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
    assert.deepEqual(errors,[]);
    console.log(`План дня: изоляция проверена; рабочие экраны — ${await plan.count() ? "видны" : "скрыты реестром"}. Проверка пройдена.`);
  } finally { await browser.close(); }
});
