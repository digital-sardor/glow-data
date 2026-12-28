import assert from "node:assert/strict";
import { randomUUID,randomBytes,createHash } from "node:crypto";
import { browserForTest } from "./local.mjs";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { test } from "node:test";

test("Сроки, цены и повторы в панели",async t=>isolatedPanel(async({fixture,owner,app,start})=>{
  const session=randomBytes(32).toString("hex");
  const digest=createHash("sha256").update(session).digest("hex");
  fixture("with a as (insert into admin.owners(email) values ('owner@example.test') returning id) insert into admin.sessions(digest,owner_id,expires_at) select '"+digest+"',id,now()+interval '1 hour' from a");
  const auth=work=>owner.begin(async sql=>{await sql`select set_config('admin.session_digest',${digest},true)`;return work(sql)});
  const change=(op,data)=>auth(sql=>sql`select admin.change(${op},${sql.json(data)})`);
  const read=(what,id=null)=>auth(async sql=>(await sql`select admin.report(${what},${id}) as r`)[0].r);
  await change("settings",{self_tier:false,downgrade_expired:true});
  for(const [tier,price] of [["basic",30000],["pro",100001]]) await change("tariff",{tier,price_sum:price,annual_price_sum:price*10,period_months:1,trial_days:14});
  await app`select glow.panel_register(${randomUUID()+'@example.test'},'disabled',null)`;
  const cab=(await read("cabinets"))[0].cabinet_id;
  const state=()=>read('cabinet',cab);
  const edit=p=>change('subscription',{cabinet_id:cab,tier:'pro',...p});
  const yesterday=fixture('select glow.business_date()-1'),future=fixture('select glow.business_date()+90');
  await t.test("G05-04 · истёкший пробный не долг",async()=>{
    await edit({status:'trial',trial_until:yesterday});
    assert.equal((await read('overview')).metrics.overdue_period_sum,0);
  });
  await t.test("G05-05 · отмена не открывает истёкшую Pro",async()=>{
    await edit({status:'active',paid_until:yesterday});
    assert.equal((await state()).tier,'basic');
    await edit({status:'cancelled',paid_until:yesterday});
    assert.equal((await state()).tier,'basic');
  });
  await t.test("G05-06 · нельзя обещать Pro с истёкшим сроком",async()=>{
    await edit({tier:'basic',status:'trial',trial_until:yesterday});
    await assert.rejects(change('grant_pro',{cabinet_id:cab}),/срок/i);
  });
  await t.test("G05-01 · повтор той же команды и две старые формы",async()=>{
    await edit({status:'active',paid_until:future});
    const rev=(await state()).revision??'none';
    const command={id:randomUUID(),cabinet_id:cab,tier:'pro',amount_sum:100001,method:'cash',apply_terms:'standard',revision:rev};
    await change('payment_renew',command);
    await change('payment_renew',command);
    await assert.rejects(change('payment_renew',{...command,id:randomUUID()}),/изменилась/i);
    await assert.rejects(edit({revision:rev,status:'active',paid_until:future}),/изменилась/i);
    assert.equal((await state()).payments.length,1);
  });
  await t.test("G05-02 · при смене тарифа не переносить цену и длительность",async()=>{
    await edit({status:'active',paid_until:future,agreed_price_sum:1000010,billing_months:12});
    await change('payment_renew',{id:randomUUID(),cabinet_id:cab,tier:'basic',amount_sum:30000,method:'cash',paid_until:future});
    const row=await state();
    assert.deepEqual([row.price_sum,row.period_months],[30000,1]);
  });
  await t.test("G05-02 · смена версии из анкеты с прежним значением цены",async()=>{
    await edit({status:'active',paid_until:future,agreed_price_sum:1000010,billing_months:12});
    const original=await state();
    await edit({tier:'basic',status:'active',paid_until:future,revision:original.revision,agreed_price_sum:original.agreed_price_sum});
    const row=await state();
    assert.deepEqual([row.price_sum,row.period_months],[30000,1]);
    await edit({tier:'pro',status:'active',paid_until:future,agreed_price_sum:51000});
    assert.equal((await state()).price_sum,51000);
  });
  await t.test("G05-02 · самостоятельный переход на другой тариф",async()=>{
    await change("settings",{self_tier:true,downgrade_expired:true});
    await edit({status:'active',paid_until:future,agreed_price_sum:1000010,billing_months:12});
    await app.begin(async sql=>{
      await sql`select set_config('glow.cabinet_id',${cab},true)`;
      assert.ok((await sql`select glow.panel_self_tier('basic') as changed`)[0].changed);
    });
    const row=await state();
    assert.deepEqual([row.price_sum,row.period_months],[30000,1]);
  });
  await t.test("G05-01 · старая быстрая выдача Pro не меняет уже другую подписку",async()=>{
    await edit({tier:'basic',status:'active',paid_until:future});
    const revision=(await state()).revision;
    await edit({tier:'basic',status:'active',paid_until:future,agreed_price_sum:15000});
    await assert.rejects(change("grant_pro",{cabinet_id:cab,revision}),/изменилась/);
    assert.equal((await state()).price_sum,15000);
  });
  await t.test("G05-02 · цена в форме телефона следует за версией",async()=>{
    await edit({status:'active',paid_until:future,agreed_price_sum:1000010,billing_months:12});
    const baseURL=await start();
    const browser=await browserForTest();
    try{
      const ctx=await browser.newContext({baseURL,viewport:{width:375,height:812},hasTouch:true,isMobile:true});
      await ctx.addCookies([{name:"glow_owner_session",value:session,domain:"127.0.0.1",path:"/admin",httpOnly:true,sameSite:"Strict"}]);
      const p=await ctx.newPage();
      p.setDefaultTimeout(12000);
      await p.goto("/admin/billing",{waitUntil:"networkidle"});
      await p.locator(".ledger-row summary").filter({hasText:"Исправить"}).first().click();
      await p.getByText(/Срок доступа не изменится/).first().waitFor();
      await p.getByRole("link",{name:"Проверить и изменить срок"}).first().click();
      await p.waitForURL(u=>u.pathname==="/admin/cabinets/"+cab && u.searchParams.get("edit")==="subscription");
      const form=p.getByRole("form",{name:"Сохранить подписку"});
      const tier=form.locator("select[name=tier]"),price=form.locator("input[name=agreed_price_sum]");
      assert.equal(await price.inputValue(),"1000010");
      await tier.selectOption("basic");
      assert.equal(await price.inputValue(),"");
      await tier.selectOption("pro");
      assert.equal(await price.inputValue(),"1000010");
      await tier.selectOption("basic");
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      p.once("dialog",d=>d.accept());
      const response=p.waitForResponse(r=>r.request().method()==="POST" && r.url().includes("/admin/cabinets/"));
      await form.getByRole("button",{name:"Сохранить подписку"}).click();
      await response;
      const row=await state();
      assert.deepEqual([row.assigned_tier,row.price_sum,row.period_months],["basic",30000,1]);
      await edit({tier:'basic',status:'trial',trial_until:yesterday});
      await p.goto("/admin/cabinets/"+cab+"?edit=pro#subscription",{waitUntil:"networkidle"});
      const trial=form.locator("input[name=trial_until]");
      assert.equal(await trial.evaluate(el=>el.validity.valid),false,"Истёкший срок нельзя подтвердить для выдачи Pro");
      await trial.fill(future);
      assert.equal(await trial.evaluate(el=>el.validity.valid),true);
      await form.getByText("После сохранения доступна версия Pro.",{exact:true}).waitFor();
      await assert.rejects(edit({grant_access:'pro',status:'trial',trial_until:yesterday}),/срок/);
      await p.goto("/admin/cabinets/"+cab+"?edit=subscription",{waitUntil:"networkidle"});
      await tier.selectOption("pro");
      await form.locator("select[name=status]").selectOption("cancelled");
      await trial.fill(yesterday);
      await form.getByText("После сохранения доступна версия Базовая.",{exact:true}).waitFor();
    }finally{await browser.close()}
  });
  await t.test("G05-07 · блокировка между выбором и подтверждением отклоняет всю операцию",async()=>{
    await edit({tier:'basic',status:'trial',trial_until:future});
    await change("block",{cabinet_id:cab,blocked:true});
    await assert.rejects(change("bulk_trial",{id:randomUUID(),ids:[cab]}),/изменился/);
    assert.equal((await state()).trial_until,future);
  });
}))
