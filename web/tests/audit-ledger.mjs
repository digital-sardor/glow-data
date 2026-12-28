import assert from "node:assert/strict";
import {test} from "node:test";
import {randomUUID} from "node:crypto";
import {withTestCabinet} from "./helpers/n2-cabinet.mjs";
import {authenticate,base,browserForTest} from "./local.mjs";

async function browserCase(label,prepare,run){
  await withTestCabinet(label,async user=>{
    const data=await user.inCabinet(prepare);
    const browser=await browserForTest();
    try{
      const ctx=await browser.newContext({baseURL:base.href,locale:"ru-RU",viewport:{width:1280,height:820}});
      const p=await ctx.newPage();
      p.setDefaultTimeout(10000);
      await authenticate(p,user,false);
      await run(p,user,data);
    }finally{await browser.close()}
  });
}

test("G06-01 · старая форма оплаты не создаёт лишний аванс",()=>browserCase("debt-audit",async sql=>{
  const [c]=await sql`insert into glow.clients(name) values('Учебная карта') returning id`;
  await sql`insert into glow.charges(client_id,amount_sum,note) values(${c.id},300000,'Услуга')`;
  return "/cabinet/clients/"+c.id;
},async(p,user,path)=>{
  const q=await p.context().newPage();
  for(const tab of [p,q]){
    await tab.goto(path+"?pay=1#payment",{waitUntil:"networkidle"});
    assert.equal((await tab.getByLabel("Сумма, сум",{exact:true}).inputValue()).replace(/\D/g,""),"300000");
  }
  const pay=tab=>tab.getByRole("button",{name:"Сохранить платёж"}).click();
  await pay(p);
  await p.waitForURL(url=>!url.searchParams.has('pay'));
  await pay(q);
  await q.getByText(/Баланс клиента изменился/).first().waitFor({timeout:5000});
  const [row]=await user.inCabinet(sql=>sql`select count(*)::int as n,sum(amount_sum)::int as cash from glow.payments`);
  assert.deepEqual(row,{n:1,cash:300000});
}));

test("G06-02 · изменённая сумма после потери ответа не подтверждается как сохранённая",()=>browserCase("correction-audit",async sql=>{
  const [c]=await sql`insert into glow.clients(name) values('Учебный пример') returning id`;
  return "/cabinet/clients/"+c.id;
},async(p,user,path)=>{
  await p.goto(path+"#finances",{waitUntil:"networkidle"});
  await p.getByText("Корректировка начисления",{exact:true}).click();
  const input=p.getByLabel("Сумма корректировки, сум");
  await input.fill("40000");
  await p.getByLabel("Причина корректировки").fill("Учебная правка");
  const submit=p.getByRole("button",{name:"Записать корректировку"});
  const match=u=>u.pathname===path;
  await p.context().route(match,async route=>{
    if(route.request().method()!=="POST")return route.fallback();
    await route.fetch({maxRedirects:0});
    await route.abort("failed");
  });
  await submit.click();
  await p.getByText(/не подтвердил|Нет связи|перед повтором/).first().waitFor();
  await p.context().unroute(match);
  await input.fill("50000");
  await submit.click();
  await p.getByText(/Корректировка по этой форме уже проведена/).first().waitFor();
  const [r]=await user.inCabinet(sql=>sql`select count(*)::int as n,abs(sum(amount_sum))::int as amount from glow.charges`);
  assert.deepEqual(r,{n:1,amount:40000});
}));

test("G06-03 · отрицательная история партии запрещена, в том числе при достаточном остатке сегодня",async()=>{
 await withTestCabinet("historycheck",async user=>{
   const batch=await user.inCabinet(async sql=>{
     const [product]=await sql`insert into glow.products(name,unit) values('Учебный препарат','мл') returning id`;
     const [batch]=await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum) values(${product.id},'A',glow.business_date()+10,400001) returning id`;
     await sql`select glow.stock2_receive_valued(${batch.id},glow.business_date()-5,100,40000,${randomUUID()})`;
     await sql`select glow.stock2_receive_valued(${batch.id},glow.business_date(),900,360001,${randomUUID()})`;
     return batch.id;
   });
   await assert.rejects(user.inCabinet(sql=>sql`select glow.stock2_post(${batch},glow.business_date()-1,-500,'loss')`),/недостаточно препарата/);
   const [row]=await user.inCabinet(sql=>sql`select glow.available_at(${batch},glow.business_date()-1)::int as before,glow.available_at(${batch},glow.business_date())::int as now`);
   assert.deepEqual(row,{before:100,now:1000});
 });
});

for(const when of ["today","visit"]) test("G06-04 · выбор даты платежа / "+when,()=>browserCase("receiptday-"+when,async sql=>{
 const [c]=await sql`insert into glow.clients(name) values('Учебный визит') returning id`;
 const [s]=await sql`insert into glow.services(name,price_sum) values('Уход',400000) returning id`;
 const [a]=await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at) values(${c.id},${s.id},glow.business_date()-1,'10:00') returning id`;
 return a.id;
},async(p,user,id)=>{
 await p.goto('/cabinet/appointments/'+id+'?close=1',{waitUntil:'networkidle'});
 const selector=p.locator('select[name=paymentDay]');
 assert.equal(await selector.inputValue(),'today');
 if(when==="visit"){
   await selector.selectOption("visit");
   await p.waitForTimeout(350);
   await p.reload({waitUntil:"networkidle"});
   assert.equal(await selector.inputValue(),when);
 }
 await p.getByLabel('Получено сейчас, сум').fill('400000');
 await p.getByRole('button',{name:'Завершить',exact:true}).click();
 await p.getByRole('region',{name:'Приём завершён'}).waitFor();
 const [r]=await user.inCabinet(sql=>sql`select p.recorded_on=glow.business_date()-${when==="visit"?1:0}::int as cash,c.recorded_on=glow.business_date()-1 as revenue from glow.payments p join glow.charges c using(visit_id)`);
 assert.deepEqual(r,{cash:true,revenue:true});
}));

test("G06-05 · последняя половина партии без потери одного сума",()=>browserCase("stock-rounding",async sql=>{
  const [c]=await sql`insert into glow.clients(name) values('Учебный контроль') returning id`;
  const [s]=await sql`insert into glow.services(name,price_sum) values('Уход',199999) returning id`;
  const [a]=await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at) values(${c.id},${s.id},glow.business_date(),'11:00') returning id`;
  const [pr]=await sql`insert into glow.products(name,unit) values('Пример','мл') returning id`;
  const [b]=await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum) values(${pr.id},'R',glow.business_date()+30,400001) returning id`;
  await sql`select glow.stock2_receive_valued(${b.id},glow.business_date(),1000,400001,${randomUUID()})`;
  await sql`select glow.stock2_post(${b.id},glow.business_date(),-500,'loss')`;
  return {id:a.id,batch:b.id};
},async(p,user,{id,batch})=>{
  await p.goto('/cabinet/appointments/'+id,{waitUntil:"networkidle"});
  await p.locator('select[name=batch]').selectOption(batch);
  await p.getByRole("button",{name:"0,5",exact:true}).click();
  await p.getByText(/ниже стоимости препарата 200\s*000/).first().waitFor();
  await p.getByRole("button",{name:"Завершить",exact:true}).click();
  await p.getByRole("region",{name:"Приём завершён"}).waitFor();
  const rows=await user.inCabinet(sql=>sql`select (-amount_delta_sum)::int cost from glow.stock_movements where batch_id=${batch} and quantity_milli < 0 order by cost desc`);
  assert.deepEqual(rows.map(r=>r.cost),[200001,200000]);
}));
