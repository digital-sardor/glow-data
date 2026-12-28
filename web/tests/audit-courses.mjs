import assert from 'node:assert/strict'
import {withTestCabinet} from './helpers/n2-cabinet.mjs'
import {browserForTest,authenticate,base} from './local.mjs'
const browser=await browserForTest()
try{for(const tier of ['pro','basic','repeat'])await withTestCabinet('courseaudit',async user=>{
 let stage='setup'
 try{
 const c=await user.inCabinet(async sql=>{
 const [c]=await sql`insert into glow.clients(name) values('Дилноза') returning id`
 const [a,b]=await sql`insert into glow.services(name,price_sum) values('Процедура А',800000),('Процедура Б',800000) returning id`
 await sql`insert into glow.service_passports(service_id,course_count,interval_days,course_price_sum) values(${a.id},2,7,800000)`
 if(tier==='repeat')return c.id
 const [p]=await sql`insert into glow.plans(client_id,name) values(${c.id},'План А') returning id`
 await sql`insert into glow.service_courses(client_id,plan_id,service_id) values(${c.id},${p.id},${a.id})`
 const [s]=await sql`insert into glow.plan_steps(client_id,plan_id,service_id,position,status,estimate_sum) values(${c.id},${p.id},${a.id},1,'booked',800000),(${c.id},${p.id},${a.id},2,'proposed',800000) returning id`
 const [apt]=await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at,plan_step_id) values(${c.id},${a.id},glow.business_date(),'10:00',${s.id}) returning id`
 await sql`insert into glow.cabinet_prefs(key,value) values('cabinet-tier',${tier}) on conflict(cabinet_id,key) do update set value=excluded.value`
 return apt.id})
 const p=await browser.newPage({baseURL:base.href,viewport:{width:1280,height:800},locale:'ru-RU'})
 p.setDefaultTimeout(6000)
 stage='login'
 await authenticate(p,user,false)
 if(tier==='repeat'){
 stage='course'
 await p.goto('/cabinet/clients/'+c,{waitUntil:'networkidle'})
 await p.getByText('Начать курс',{exact:true}).click()
 const input=p.getByLabel('Предоплата за курс',{exact:true}),btn=p.getByRole('button',{name:'Создать курс',exact:true})
 await input.fill('200000')
 const state=()=>user.inCabinet(sql=>sql`select count(*) as n,sum(amount_sum) as amount from glow.payments`)
 await p.route(u=>u.pathname==='/cabinet/clients/'+c,async r=>{
 if(r.request().method()!=='POST')return r.continue()
 await r.fetch({maxRedirects:0});await r.abort('failed')},{times:1})
 await btn.click()
 await p.waitForTimeout(1100)
 const before=await state()
 const usable=await input.isEditable().catch(()=>false)
 assert.ok(usable);assert.equal(before[0].amount,'200000')
 stage='retry'
 await input.fill('300000')
 await btn.click()
 await p.getByText(/Курс уже создан с другими данными/).first().waitFor()
 const [saved]=await state();assert.equal(saved.n,'1');assert.equal(saved.amount,'200000')
 }else{
 stage='change'
 await p.goto('/cabinet/appointments/'+c,{waitUntil:'networkidle'})
 const f=p.getByRole('region',{name:'Закрытие приёма'})
 await f.getByText('Изменить услугу или цену',{exact:true}).click()
 await f.locator('input[name=service]').fill('Процедура Б')
 await f.getByLabel('Цена, сум',{exact:true}).fill('800000')
 await f.getByLabel('Получено сейчас, сум').fill('800000')
 stage='submit'
 await f.getByRole('button',{name:'Завершить',exact:true}).click()
 await p.getByText(/Выбрана другая услуга/).first().waitFor()
 const result=await user.inCabinet(sql=>sql`select glow.panel_policy()->>'tier' as tier,s.status,(select count(*) from glow.visits) as visits,(select count(*) from glow.payments) as payments,(select count(*) from glow.charges ch where ch.service_id<>s.service_id) as mismatch from glow.plan_steps s where position=1`)
 assert.equal(result[0].tier,tier);assert.equal(result[0].visits,'0');assert.equal(result[0].payments,'0');assert.equal(result[0].status,'booked')
 }
 await p.close()
 }catch(e){console.log('FAIL',tier,stage,e.name);process.exitCode=1}
})}finally{await browser.close()}
if(!process.exitCode)console.log('PASS G08-02 G08-04')
