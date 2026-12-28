import assert from 'node:assert/strict'
// Only run with a disposable local cabinet through npm run test:audit-plans.
import {withTestCabinet} from './helpers/n2-cabinet.mjs'
import {browserForTest,authenticate,base} from './local.mjs'
await withTestCabinet('planaudit',async user=>{
 const apt=await user.inCabinet(async sql=>{
 const [c]=await sql`insert into glow.clients(name) values('Дилноза') returning id`
 const [a,b]=await sql`insert into glow.services(name,price_sum) values('Процедура А',800000),('Процедура Б',800000) returning id`
 for(const [s,title] of [[a,'Альфа'],[b,'Бета']]){
 const [p]=await sql`insert into glow.plans(client_id,name) values(${c.id},${title}) returning id`
 await sql`insert into glow.plan_steps(client_id,plan_id,service_id,position,status,window_from,window_to) values(${c.id},${p.id},${s.id},1,'agreed',glow.business_date()+55,glow.business_date()+60)`}
 const [ap]=await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at) values(${c.id},${b.id},glow.business_date(),'10:00') returning id`
 return ap.id})
 const state=async()=>await user.inCabinet(sql=>sql`select p.name,s.window_from-glow.business_date() as d1,s.window_to-glow.business_date() as d2, (select count(*) from glow.visits) as visits from glow.plan_steps s join glow.plans p on p.id=s.plan_id order by 1`)
 const b=await browserForTest()
 let stage='auth'
 try{
 const p=await b.newPage({baseURL:base.href,viewport:{width:402,height:874},isMobile:true,hasTouch:true,locale:'ru-RU'})
 p.setDefaultTimeout(8000)
 await authenticate(p,user,false)
 stage='open'
 await p.goto('/cabinet/appointments/'+apt,{waitUntil:'networkidle'})
 const f=p.getByRole('region',{name:'Закрытие приёма'})
 await f.getByLabel('Следующий этап').selectOption({label:'Через 3–4 недели'})
 const before=await state()
 stage='close'
 const s=performance.now()
 await f.getByRole('button',{name:'Завершить',exact:true}).click()
 await p.getByRole('region',{name:'Приём завершён'}).waitFor()
 const ms=Math.round(performance.now()-s)
 const after=await state()
 assert.equal(after[0].d1,55);assert.equal(after[0].d2,60);assert.equal(after[0].visits,'1');console.log('PASS G08-03')
 }catch(e){console.log(JSON.stringify({stage,error:e.name}));process.exitCode=1}finally{await b.close()}
})
