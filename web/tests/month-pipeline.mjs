import assert from "node:assert/strict";
import {mkdir} from "node:fs/promises";
import {authenticate,base,browserForTest,localTLS} from "./local.mjs";
import {withTestCabinet} from "./helpers/n2-cabinet.mjs";

const shots=process.env.NATIVE_SHOTS;
if(shots) await mkdir(shots,{recursive:true});
await withTestCabinet("pipeline",async user=>{
  const clock=await user.inCabinet(async sql=>{
    const [date]=await sql`select glow.business_date()::text as today,
      (now() at time zone 'Asia/Tashkent')::time as clock,
      (date_trunc('month',glow.business_date())+interval '1 month - 1 day')::date::text as last`;
    await sql`insert into glow.cabinet_prefs(key,value) values ('cabinet-tier','pro')`;
    await sql`insert into glow.schedule_week(weekday,starts_at,ends_at) select n,'09:00','17:00' from generate_series(0,6) n`;
    const [a,b]=await sql`insert into glow.clients(name) values ('Учебная А'),('Учебная Б') returning id`;
    const [s,t]=await sql`insert into glow.services(name,minutes,price_sum) values ('Уход',60,120000),('Консультация',30,90000) returning id`;
    for(const [age,client,service,duration,amount] of [[100,b,s,null,120000],[6,a,s,60,120000],[5,a,s,60,120000],[4,a,s,60,120000],[3,a,s,60,120000],[2,a,s,60,120000],[0,a,t,30,90000]]){
      const [booking]=await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at,duration_minutes)
        values(${client.id},${service.id},glow.business_date()-${age}::int,'11:00',${duration}) returning id`;
      const [v]=await sql`insert into glow.visits(client_id,visited_on,appointment_id)
        values(${client.id},glow.business_date()-${age}::int,${booking.id}) returning id`;
      await sql`insert into glow.charges(client_id,visit_id,service_id,recorded_on,amount_sum)
        values(${client.id},${v.id},${service.id},glow.business_date()-${age}::int,${amount})`;
    }
    for(const [at,status] of [["00:00","cancelled"],["01:00","no_show"],["03:00","cancelled"],["03:15","cancelled"],["11:00","cancelled"]]){
      await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at,status,duration_minutes)
        values(${a.id},${s.id},glow.business_date(),${at},${status},60)`;
    }
    await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at,duration_minutes)
      values(${a.id},${s.id},${date.last},'20:00',60),(${a.id},null,${date.last},'21:00',60),(${a.id},${s.id},${date.last}::date+1,'12:00',60)`;
    const [total]=await sql`select sum(amount_sum)::int as n from glow.charges where recorded_on>=date_trunc('month',glow.business_date())`;
    return {...date,earned:total.n};
  });
  const b=await browserForTest();
  try {
    const phone=process.env.TEST_BROWSER==="webkit";
    const p=await b.newPage({baseURL:base.href,...localTLS(base),locale:"ru-RU",isMobile:phone,hasTouch:phone,reducedMotion:"reduce"});
    p.setDefaultTimeout(12000);
    await authenticate(p,user,false);
    await p.goto("/cabinet/analytics?p=12m&cmp=off",{waitUntil:"networkidle"});
    const panel=p.getByTestId("month-pipeline");
    await panel.locator("summary").click();
    const number=async loc=>Number((await loc.textContent()).replace(/\D/g,""));
    const future=clock.today!==clock.last || clock.clock<"20:00";
    if(future){
      assert.equal(await number(panel.locator("strong")),clock.earned+120000);
      assert.equal(await number(panel.locator("dd").first()),clock.earned);
      assert.equal(await number(panel.locator("dd").nth(1)),120000);
      assert.equal(await panel.getByRole("link",{name:/Без цены · 1/}).getAttribute("href"),"/cabinet?day="+clock.last+"#day-bookings");
    }
    if(clock.clock>"11:00"){
      assert.equal(await number(panel.locator("dd").last()),240000);
      assert.match(await panel.innerText(),/Время заняли другие записи · 1\. Пересечения отмен и неявок · 2\./);
    }
    const tab=name=>p.getByRole("tab",{name,exact:true}).click();
    for(const [width,height] of phone?[[402,874],[440,956]]:[[1093,540],[1728,1117]]){
      await p.setViewportSize({width,height});
      await p.evaluate(dark=>{document.documentElement.dataset.theme=dark?"dark":"light"},width===440);
      async function shot(id,element){
        await element.evaluate(e=>e.scrollIntoView({block:"start",behavior:"instant"}));
        await p.waitForTimeout(220);
        assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
        if(shots) await p.screenshot({path:shots+"/"+id+"-"+width+".png",scale:"css"});
      }
      await shot("pipeline",panel);
      await tab("Часы");
      const windows=p.getByRole("region",{name:"Ближайшие окна"});
      await windows.getByText(/Средний чек за 5 визитов/).waitFor();
      await shot("week",windows);
      await tab("Услуги");
      const services=p.locator("#panel-services");
      await services.getByRole("button",{name:"За час",exact:true}).click();
      const ranks=services.getByTestId("service-rank");
      assert.equal(await ranks.count(),1);
      assert.equal(await number(ranks.first().locator("strong")),180000);
      await shot("rate",services);
    }
    await tab("Клиенты");
    await p.getByRole("link",{name:"Открыть очередь напоминаний"}).click();
    await p.getByRole("button",{name:/Давно не была/,pressed:true}).waitFor();
    console.log("PASS month pipeline, overlap, repeat visits, hourly yield, gap estimate, reminder filter");
  }finally{await b.close()}
});
