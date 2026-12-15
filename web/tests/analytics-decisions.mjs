import assert from "node:assert/strict";
import {withTestCabinet} from "./helpers/n2-cabinet.mjs";
import {authenticate,base,browserForTest,localTLS} from "./local.mjs";

await withTestCabinet("analytics-decisions",async user=>{
  const {today,start,expenseDay}=await user.inCabinet(async sql=>{
    const [dates]=await sql`select glow.business_date()::text as today,
      (glow.business_date()-100)::text as start, (glow.business_date()-120)::text as "expenseDay"`;
    await sql`insert into glow.cabinet_prefs(key,value) values ('cabinet-tier','pro')`;
    await sql`insert into glow.schedule_week(weekday,starts_at,ends_at)
      select n,'09:00','18:00' from generate_series(0,6) n`;
    const [a,b,c]=await sql`insert into glow.clients(name) values ('Учебная А'),('Учебная Б'),('Учебная В') returning id`;
    const [first,second]=await sql`insert into glow.services(name,minutes) values ('Первая',60),('Вторая',45) returning id`;
    const [product]=await sql`insert into glow.products(name,unit) values('Материал','мл') returning id`;
    const [batch]=await sql`insert into glow.batches(product_id,series,expires_on,unit_cost_sum)
      values(${product.id},'Тест',glow.business_date()+180,100000) returning id`;
    await sql`select glow.move_stock(${batch.id},glow.business_date()-100,10)`;
    for(const [client,age,price,svc,qty] of [
      [a,90,300000,first,2500],[a,30,100000,second,0],[b,80,100000,second,0],
      [b,80,100000,second,0],[c,10,150000,first,1500]
    ]){
      const [v]=await sql`insert into glow.visits(client_id,visited_on) values(${client.id},glow.business_date()-${age}::int) returning id`;
      await sql`insert into glow.charges(client_id,visit_id,service_id,recorded_on,amount_sum)
        values(${client.id},${v.id},${svc.id},glow.business_date()-${age}::int,${price})`;
      if(qty)await sql`select glow.stock2_consume(${batch.id},glow.business_date()-${age}::int,${qty},${client.id},${v.id})`;
    }
    await sql`select glow.stock2_post(${batch.id},glow.business_date(),-500,'loss',null,null,null,gen_random_uuid(),'Учебные потери')`;
    await sql`insert into glow.expenses(category,amount_sum,recorded_on) values
      ('Только расход',70000,glow.business_date()-120),('Расход',120000,glow.business_date())`;
    const [expense]=await sql`insert into glow.expenses(category,amount_sum,recorded_on) values ('Исправление',12345,glow.business_date()) returning id`;
    await sql`select glow.reverse_expense(${expense.id},glow.business_date())`;
    return dates;
  });
  const browser=await browserForTest();
  try{
    const page=await browser.newPage({baseURL:base.href,...localTLS(base),viewport:{width:390,height:750},hasTouch:true,isMobile:true,locale:"ru-RU"});
    page.setDefaultTimeout(9000);
    await authenticate(page,user,false);
    const path=(a,b)=>"/cabinet/analytics?p=custom&from="+a+"&to="+b+"&cmp=off";
    const result=page.getByTestId("period-result");
    const amount=async()=>Number((await result.locator("strong").textContent()).replace(/\s|сум/g,"").replace("−","-"));
    await page.goto(path(expenseDay,expenseDay),{waitUntil:"networkidle"});
    assert.equal(await amount(),-70000,"Отдельный расход без визитов");
    await page.goto(path(start,today).replace("cmp=off","cmp=prev"),{waitUntil:"networkidle"});
    assert.ok((await result.locator("summary").textContent()).replace(/\s/g,"").includes("+250000сум"),
      "Изменение результата от убытка −70 000 к прибыли 180 000");
    assert.equal(await amount(),180000,"750000 − 400000 − 50000 − 120000");
    await result.locator("summary").click();
    assert.equal(await result.locator("dd").count(),4);
    const tab=name=>page.getByRole("tab",{name,exact:true}).click();
    await tab("Клиенты");
    const cohort=page.getByTestId("first-return");
    assert.equal(await cohort.locator("strong").textContent(),"1 из 2","Повтор ровно на 60-й день, два визита за день и незавершённое окно");
    await page.setViewportSize({width:1093,height:540});
    await tab("Услуги");
    const panel=page.locator("#panel-services");
    const top=panel.getByTestId("service-rank").first();
    await top.waitFor();
    const calc=panel.locator("details").filter({hasText:"Остаток за час и изменение цены"});
    await calc.locator("summary").click();
    await calc.locator("select").selectOption({label:"Первая"});
    await calc.locator('input[type=range]').press("ArrowRight");
    const change=await calc.locator("dd").last().innerText();
    assert.equal(change.replace(/\D/g,""),"22500","5 % от 450000 за две процедуры");
    assert.equal(await calc.locator("dd").nth(1).innerText(),"—","Не подставляем длительность из прайса вместо фактической");
    await calc.getByRole("button",{name:"Вернуть исходную цену"}).click();
    await calc.locator("summary").click();
    assert.equal(await top.locator("b").textContent(),"Первая");
    for(const label of ["Остаток","За визит","Визиты"]){
      await panel.getByRole("button",{name:label,exact:true}).click();
      assert.equal(await top.locator("b").textContent(),"Вторая");
    }
    await panel.getByRole("button",{name:"Таблица",exact:true}).click();
    assert.equal(await panel.locator("table:visible tbody tr").first().locator("td").first().textContent(),"Вторая");
    await page.setViewportSize({width:390,height:750});
    await tab("Часы");
    const week=page.getByRole("region",{name:"Ближайшие окна"});
    await week.getByRole("button",{name:"90 мин"}).click();
    const target=week.locator('a[href*="minutes=90"]').first();
    const slot=new URL(await target.getAttribute("href"),base);
    await target.click();
    const form=page.getByRole("dialog",{name:"Записать клиента"});
    assert.equal(await form.getByLabel("Дата записи").inputValue(),slot.searchParams.get("day"));
    assert.equal(await form.getByLabel("Время записи").inputValue(),slot.searchParams.get("time"));
    assert.equal(await form.locator('[name="durationMinutes"]').inputValue(),"90");
    console.log("PASS расходы, потери, исправления, период без визитов, повторный клиент, рейтинг услуг и переход к свободному окну");
  } finally {await browser.close()}
});
