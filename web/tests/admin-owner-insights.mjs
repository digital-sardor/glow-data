import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {isolatedPanel} from "./n3-admin-fresh-install.mjs";
import {withAdminBrowser} from "./n3-admin-browser-fixture.mjs";

await isolatedPanel(async f=>{
  const ids=Array.from({length:6},()=>randomUUID());
  for(const [i,age] of [14,43,13,44,3,1].entries()){
    f.fixture(`
      insert into glow.cabinets(id,registered_at) values ('${ids[i]}',now()-interval '${age} days');
      insert into glow.accounts(cabinet_id,email,password_hash) values ('${ids[i]}','owner-case-${i}@example.test','disabled');
      insert into glow.profiles(cabinet_id,owner_name,cabinet_title) values ('${ids[i]}','Учебное имя','Кабинет ${i}');
    `);
  }
  f.fixture(`
    insert into glow.clients(cabinet_id,name,created_on)
      values ('${ids[0]}','Только внутри кабинета',glow.business_date()-6);
    insert into admin.subscriptions(cabinet_id,tier,status,paid_until,trial_until,agreed_price_sum,billing_months) values
      ('${ids[0]}','pro','active',glow.business_date(),null,1200000,12),
      ('${ids[1]}','pro','active',glow.business_date()+6,null,200000,1),
      ('${ids[2]}','pro','trial',null,glow.business_date()+7,900000,1),
      ('${ids[3]}','pro','active',glow.business_date()+14,null,0,1),
      ('${ids[4]}','basic','active',glow.business_date()+30,null,null,1),
      ('${ids[5]}','pro','active',glow.business_date()-1,null,50000,1);
    insert into glow.developer_feedback(id,cabinet_id,body,submitted_at) values
      (gen_random_uuid(),'${ids[3]}','Вчерашнее обращение',now()-interval '1 day'),
      (gen_random_uuid(),'${ids[3]}','Сегодняшнее обращение',now());
    insert into admin.service_expenses(id,title,category,incurred_on,amount_sum)
      values(gen_random_uuid(),'Проверка расходов','hosting',glow.business_date(),320000);
  `);
  const base=new URL(await f.start());
  await withAdminBrowser(async({context,report})=>{
    const overview=await report("overview");
    assert.equal(overview.metrics.mrr_sum,300000);
    assert.equal(overview.metrics.overdue,1);
    const ctx=await context(1093);
    try{
      const page=await ctx.newPage();
      page.setDefaultTimeout(12000);
      const open=async path=>{
        await page.goto(path,{waitUntil:"networkidle"});
        assert.ok(!((await page.locator("body").innerText()).includes("Только внутри кабинета")));
      };
      await open("/admin");
      const signal=page.locator('[data-owner-group="quietPaid"]');
      assert.match((await signal.innerText()).replace(/\s/g,""),/200000сум/);
      await signal.click();
      await page.waitForURL("**/admin/cabinets?set=quietPaid");
      assert.match(await page.locator(".dt-meta").innerText(),/^1 кабинет/);
      await open("/admin/inbox");
      await page.locator('a[href$="status=waiting"]').click();
      await page.waitForURL("**/admin/inbox?status=waiting");
      await page.locator('a[href$="status=waiting"][aria-current="page"]').waitFor();
      const queue=page.getByRole("list",{name:"Список обращений"});
      await queue.getByText("Вчерашнее обращение",{exact:true}).waitFor();
      assert.equal(await queue.getByText("Сегодняшнее обращение",{exact:true}).count(),0);
      await open("/admin/product?view=growth");
      const week=page.getByRole("region",{name:"Вторая неделя"});
      assert.match(await week.innerText(),/50\s*%/);
      await week.locator('a[href*="set=noReturn"]').click();
      await page.waitForURL("**/admin/cabinets?set=noReturn");
      assert.match(await page.locator(".dt-meta").innerText(),/^1 кабинет/);
      await open("/admin/billing?view=money");
      const money=(await page.locator("main").innerText()).replace(/\s/g,"");
      assert.ok(money.includes("Доходнаплатящийкабинет150000сум"));
      assert.ok(money.includes("Расходынаплатящийкабинет160000сум"));
      assert.ok(money.includes("Дляпокрытиярасходов3"));
      assert.ok((await page.locator('a[href$="set=renewal"]').innerText()).replace(/\s/g,"").includes("1400000сум"));
      assert.match(await page.locator('a[href$="set=renewalNext"]').innerText(),/пробных 1/);
      await page.locator('a[href$="set=renewal"]').click();
      await page.waitForURL("**/admin/cabinets?set=renewal");
      assert.match(await page.locator(".dt-meta").innerText(),/^2 кабинета/);
    } finally { await ctx.close(); }
  },{...f,base});
});
console.log("PASS owner metrics, access, week 2, trial limits, annual terms and drilldown");
