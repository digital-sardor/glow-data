// Обычный сервер проверяет реально доступный уровень; для QA-копии со всеми
// флажками U включёнными TEST_SERVICES_PREVIEW=1 требует весь браузерный сценарий.
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { authenticate, base, browserForTest, doubleSubmit } from "./local.mjs";

const path = "/cabinet/settings/services";
const preview = process.env.TEST_SERVICES_PREVIEW === "1";
const shots = process.env.TEST_SCREENSHOT_DIR;
async function layouts(page, key) {
  for (const width of [375, 1440]) {
    await page.setViewportSize({ width, height: width===375 ? 812 : 900 });
    for (const theme of ["light","dark"]) {
      await page.evaluate(theme => localStorage.setItem("glow-theme",theme), theme);
      await page.reload();
      await page.locator(`html[data-theme="${theme}"]`).waitFor();
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), key+" / "+width);
      if (shots) { await mkdir(shots,{ recursive:true }); await page.screenshot({ path:join(shots,`${key}-${width}-${theme}.png`) }); }
    }
  }
}
await withTestCabinet("services", async user => {
  const fixture = await user.inCabinet(async sql => {
    const [s] = await sql`insert into glow.services (name,price_sum,minutes) values ('Биоревитализация',1200000,60) returning id`;
    const [p] = await sql`insert into glow.products (name,unit) values ('Ревиталь HA','шприц') returning id`;
    const [batch] = await sql`insert into glow.batches (product_id,series,expires_on,unit_cost_sum) values (${p.id},'B',glow.business_date()+365,500000) returning id`;
    await sql`select glow.move_stock(${batch.id},glow.business_date()-2,5,null,null)`;
    const [c] = await sql`insert into glow.clients (name) values ('Тестовая Дилноза') returning id`;
    const [prior, apt] = await sql`insert into glow.appointments (client_id,service_id,scheduled_on,scheduled_at)
      values (${c.id},${s.id},glow.business_date()-1,'09:00'),(${c.id},${s.id},glow.business_date(),'10:00') returning id`;
    await sql`select * from glow.close_appointment(${prior.id},gen_random_uuid(),glow.business_date()-1,${s.id},
      1000000,0,${batch.id},1,0,'cash',0,'')`;
    await sql`insert into glow.service_passports(service_id,repeat_from_days,repeat_to_days,product_id,norm_milli) values(${s.id},21,28,${p.id},1000)`;
    return { s:s.id, p:p.id, batch:batch.id, c:c.id, apt:apt.id };
  });
  await withTestCabinet("services-other", async other => {
    await other.inCabinet(async sql => {
      assert.equal((await sql`select * from glow.service_passports where service_id=${fixture.s}`).length,0);
      assert.equal((await sql`update glow.service_passports set norm_milli=1 where service_id=${fixture.s} returning service_id`).length,0);
    });
    await assert.rejects(other.inCabinet(sql => sql`insert into glow.service_passports(service_id) values(${fixture.s})`), {code:"23503"});
  });
  const browser = await browserForTest();
  try {
    const page = await browser.newPage({baseURL:base.href, viewport:{width:375,height:812}});
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    await authenticate(page,user,false);
    await page.goto("/cabinet/settings");
    const link = page.getByRole("link",{name:"Открыть прайс"});
    if (!await link.count()) {
      assert.ok(!preview, "В QA-копии должен быть доступен прайс");
      assert.equal((await page.goto(path)).status(),404);
      console.log("Услуги: миграция, изоляция и скрытый маршрут проверены.");
      return;
    }
    await link.click();
    await page.waitForURL(url => url.pathname===path);
    await page.getByRole("heading",{name:"Услуги",exact:true}).waitFor();
    await layouts(page,"catalog");
    await page.getByText("Набор услуг по специализации",{exact:true}).click();
    await page.locator('[name=speciality]').selectOption("injections");
    await page.getByRole("button",{name:"Добавить услуги"}).click();
    await page.getByRole("link",{name:/Мезотерапия/}).waitFor();
    await page.getByRole("link",{name:/Биоревитализация/}).click();
    await page.getByLabel("Название услуги").waitFor();
    await layouts(page,"passport");
    if (preview || await page.locator("[name=passport]").count()) {
      await page.getByLabel("Процедур в курсе").fill("4");
      await page.getByLabel("Интервал в курсе, дней").fill("28");
      await page.getByLabel("Цена одной процедуры в курсе").fill("1000000");
      await page.getByLabel("Перед процедурой",{exact:true}).fill("Взять карту.");
      await page.getByRole("button",{name:"Сохранить услугу"}).click();
      await page.waitForURL(url => url.pathname===path && !url.search);
      await user.inCabinet(async sql => {
        const [p] = await sql`select * from glow.service_passports where service_id=${fixture.s}`;
        assert.equal(p.course_count,4); assert.equal(p.before_note,"Взять карту."); assert.equal(p.norm_milli,1000);
      });
      await page.goto("/cabinet/appointments/"+fixture.apt);
      await page.locator("select[name=batch]").waitFor({state:"attached"});
      assert.equal(await page.locator("select[name=batch]").inputValue(),fixture.batch);
      assert.equal(await page.locator("input[name=price]").inputValue(),"1200000");
      await page.getByRole("button",{name:"Предложить следующий визит"}).click();
      assert.equal(await page.locator("[name=nextWindow]").inputValue(),"custom");
      if (preview || await page.getByRole("button",{name:"Повторить прошлый приём"}).count()) {
        await page.getByRole("button",{name:"Повторить прошлый приём"}).click();
        assert.equal(await page.locator("input[name=price]").inputValue(),"1000000");
      }
      await layouts(page,"visit");
    }
    if (preview) {
      const clientPath = "/cabinet/clients/"+fixture.c;
      await page.goto(clientPath);
      await page.getByText("Начать курс",{exact:true}).click();
      await page.getByLabel("Предоплата за курс",{exact:true}).fill("4000000");
      await doubleSubmit(page,page.getByRole("button",{name:"Создать курс",exact:true}));
      await page.locator("#service-course").getByText("0 из 4",{exact:true}).waitFor();
      await page.getByText("Вспомнить перед приёмом",{exact:true}).click();
      await page.getByLabel("Напоминание специалисту").fill("Посмотреть фото прошлого визита.");
      await page.locator("#service-reminder").getByRole("button",{name:"Сохранить заметку"}).click();
      await page.waitForURL(url => url.hash==="#service-reminder");
      const second = await user.inCabinet(async sql => {
        const [course]=await sql`select plan_id,payment_id from glow.service_courses where client_id=${fixture.c}`;
        const [payment]=await sql`select amount_sum from glow.payments where id=${course.payment_id}`; assert.equal(Number(payment.amount_sum),4000000);
        assert.equal((await sql`select id from glow.payments where client_id=${fixture.c}`).length,1);
        const steps=await sql`select id from glow.plan_steps where plan_id=${course.plan_id} order by position`;
        assert.equal(steps.length,4);
        await sql`update glow.appointments set plan_step_id=${steps[0].id} where id=${fixture.apt}`;
        const [next]=await sql`insert into glow.appointments(client_id,service_id,plan_step_id,scheduled_on,scheduled_at)
          values(${fixture.c},${fixture.s},${steps[1].id},glow.business_date(),'13:00') returning id`;
        return next.id;
      });
      // После проверки черновика начинаем с настоящей согласованной цены шага курса.
      await page.evaluate(key=>localStorage.removeItem(key),"glow-close-draft:"+fixture.apt);
      await page.goto("/cabinet/appointments/"+fixture.apt);
      await page.getByText("Посмотреть фото прошлого визита.",{exact:false}).first().waitFor();
      assert.equal(await page.locator("input[name=price]").inputValue(),"1000000");
      await page.getByText("Изменить услугу или цену",{exact:true}).click();
      await page.getByLabel("Скидка, сум",{exact:true}).fill("100000");
      await page.getByLabel("Причина скидки",{exact:true}).fill("Скидка постоянной клиентке");
      await page.locator('input[name=quantity]').fill("2");
      await page.getByText("Больше нормы на 1 шприц.",{exact:true}).waitFor();
      await doubleSubmit(page,page.getByRole("button",{name:"Завершить",exact:true}));
      await page.getByText("Скидка постоянной клиентке",{exact:false}).first().waitFor();
      await page.getByText(/Использовано 2 шприц/).waitFor();
      await page.goto("/cabinet/appointments/"+second);
      await page.getByRole("button",{name:"Завершить",exact:true}).click();
      await page.getByRole("heading",{name:"Приём завершён"}).waitFor();
      await page.goto(clientPath);
      await page.locator("#service-course").getByText("2 из 4",{exact:true}).waitFor();
      await page.goto("/cabinet/finances");
      const summary=page.getByRole("region",{name:"Скидки за месяц",exact:true});
      await summary.waitFor(); assert.match(await summary.innerText(),/100\s000 сум/);
    }
    if (process.env.TEST_SERVICES_LAYOUT === "1") {
      const { execFile } = await import("node:child_process");
      const { promisify } = await import("node:util");
      const { stdout } = await promisify(execFile)(process.execPath,["tests/n2-layout.mjs"], {
        env: { ...process.env, DEMO_CABINET_EMAIL:user.email, DEMO_CABINET_PASSWORD:user.password,
          N2_LAYOUT_PATHS:[path,path+"?service="+fixture.s,"/cabinet/appointments/"+fixture.apt].join(",") },
      });
      console.log(stdout.trim());
    }
    assert.deepEqual(errors,[]);
    console.log("Услуги: прайс, набор, паспорт и доступные действия приёма прошли проверку на 375 и 1440 в обеих темах.");
  } finally { await browser.close(); }
});
