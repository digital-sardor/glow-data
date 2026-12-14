import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

const shots=process.env.JOURNEY_SHOTS;
if(shots)await mkdir(shots,{recursive:true});
await isolatedPanel(async f=>{
  const ids=[randomUUID(),randomUUID(),randomUUID()];
  const client=randomUUID(), appt=randomUUID(),payment=randomUUID();
  for(const [i,id] of ids.entries())f.fixture(`
    insert into glow.cabinets(id,registered_at) values ('${id}',now()-interval '${i===2?1:45} days');
    insert into glow.accounts(cabinet_id,email,password_hash) values ('${id}','study${i}@example.test','disabled');
  `);
  f.fixture(`
    insert into glow.clients(id,cabinet_id,name,created_on) values ('${client}','${ids[0]}','Только учебный клиент',glow.business_date()-44);
    insert into glow.appointments(id,cabinet_id,client_id,scheduled_on,scheduled_at,created_at)
      values ('${appt}','${ids[0]}','${client}',glow.business_date()-38,'11:00',now()-interval '38 days');
    insert into glow.visits(client_id,cabinet_id,visited_on,appointment_id,created_at)
      values ('${client}','${ids[0]}',glow.business_date()-38,'${appt}',now()-interval '38 days');
    insert into glow.appointments(cabinet_id,client_id,scheduled_on,scheduled_at,created_at)
      values ('${ids[0]}','${client}',glow.business_date()-15,'13:00',now()-interval '15 days');
    insert into admin.invitations(id,tier,trial_days,valid_until,used_at,used_by)
      select gen_random_uuid(),'pro',14,glow.business_date()-31,now()-interval '45 days',id from glow.cabinets
      where id in ('${ids[0]}','${ids[1]}');
    insert into admin.payments(id,cabinet_id,amount_sum,method,paid_on)
      values ('${payment}','${ids[0]}',100000,'cash',glow.business_date()-35);
    insert into admin.journal(actor,action,cabinet_id,details)
      select 'test','cabinet.tier','${ids[0]}','{"previous_tier":"basic","tier":"pro"}' from generate_series(1,2);
  `);
  const base=new URL(await f.start());
  await withAdminBrowser(async({context,report})=>{
    const product=await report("product");
    assert.ok(!JSON.stringify(product).includes(client));
    const j=product.journey;
    assert.equal((await report("overview")).funnel.first_visit,1);
    assert.equal(j.first_clients,1);
    assert.deepEqual([j.registered,j.bookings,j.completed,j.repeated,j.upgraded,j.median_days],[3,1,1,1,1,7]);
    assert.deepEqual([j.base1,j.day1,j.base7,j.day7,j.base30,j.day30],[2,1,2,1,2,1]);
    assert.deepEqual([j.trials,j.converted],[2,1]);
    for(const [width,height] of [[1720,926],[1093,540],[911,460],[390,750],[320,610]]){
      const ctx=await context(width,width===911?"dark":"light");
      const p=await ctx.newPage();
      await p.setViewportSize({width,height});
      await p.goto("/admin/product?view=growth",{waitUntil:"networkidle"});
      await p.getByRole("heading",{name:"Возврат в кабинет"}).waitFor({timeout:7000});
      assert.equal(await p.locator(".journey-stats li").count(),8);
      assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      if(shots)await p.screenshot({path:shots+"/journey-"+width+".png",fullPage:true});
      await p.getByText("Как считаются показатели",{exact:true}).click();
      await p.getByText(/Для пробного периода/).waitFor();
      await ctx.close();
    }
    f.fixture(`insert into admin.payments(id,cabinet_id,amount_sum,method,paid_on,reversal_of)
      values(gen_random_uuid(),'${ids[0]}',-100000,'cash',glow.business_date(),'${payment}')`);
    assert.equal((await report("product")).journey.converted,0);
  },{...f,base});
});
console.log("PASS journey, denominators, reversal and five viewport sizes");
