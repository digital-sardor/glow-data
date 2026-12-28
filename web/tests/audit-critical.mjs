// Local-only regression tests. No real data, no credentials in test output.
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {authenticate,base,browserForTest,logout,query,credentials,cleanCabinet} from './local.mjs'
import {withTestCabinet} from './helpers/n2-cabinet.mjs'
import {seedControlExample} from '../scripts/control-example.mjs'
import {removeCabinetPhotos} from './storage.mjs'
const button=(p,name)=>p.getByRole('button',{name,exact:true})
const clickText=(p,text)=>p.getByText(text,{exact:true}).first().click()
const setup=async (user,run,create=false)=>{
 const b=await browserForTest()
 try{
  const ctx=await b.newContext({baseURL:base.href,locale:'ru-RU',timezoneId:'Asia/Tashkent',viewport:{width:402,height:874},hasTouch:true,isMobile:true})
  ctx.setDefaultTimeout(10000)
  const p=await ctx.newPage()
  await authenticate(p,user,create)
  await run(p,ctx)
 }finally{await b.close()}
}

test('G01-01 · возвращённый визит сохраняет цену, шаг и следующее окно',async()=>{
 const user=credentials('course-return')
 try{await setup(user,async p=>{
  const ids=await seedControlExample(user.email)
  const path='/cabinet/appointments/'+ids.appointment
  await p.goto(path,{waitUntil:'networkidle'})
  await p.getByRole("link",{name:"Отменить",exact:true}).click()
  await p.locator('#cancel-booking[open]').waitFor()
  await button(p,'Отменить запись').click()
  await button(p,'Вернуть запись').click()
  await p.getByText('Перенести запись',{exact:true}).first().waitFor()
  await p.reload({waitUntil:'networkidle'})
  const price=Number((await p.locator('input[name=price]').inputValue()).replace(/\D/g,''))
  await p.getByRole('button',{name:/Выбрать партию B/}).click()
  await button(p,'1,0').click()
  await p.getByLabel('Следующий этап').selectOption({label:'Через 3–4 недели'})
  await button(p,'Завершить').click()
  await p.getByRole('region',{name:'Приём завершён'}).waitFor()
  const actual=JSON.parse(query(`select json_build_object(
   'advance',(select sum(amount_sum) from glow.payments where client_id='${ids.client}')-(select sum(amount_sum) from glow.charges where client_id='${ids.client}'),
   'status',(select status from glow.plan_steps where client_id='${ids.client}' and position=3),
   'window',(select window_from=glow.business_date()+21 and window_to=glow.business_date()+28 from glow.plan_steps where client_id='${ids.client}' and position=4))`))
  assert.deepEqual({...actual,price},{advance:1000000,status:'done',window:true,price:1000000})
  await p.getByRole('link',{name:'Записать снова',exact:true}).click()
  const book=button(p,'Записать')
  await book.waitFor()
  const changeStep=status=>query(`update glow.plan_steps set status='${status}' where client_id='${ids.client}' and position=4`)
  const count=()=>query(`select count(*) from glow.appointments where client_id='${ids.client}'`)
  const before=count()
  changeStep("postponed")
  const reply=p.waitForResponse(r=>r.request().method()==='POST' && r.url().includes('/cabinet'))
  await book.click()
  await reply
  assert.equal(count(),before,'Повтор не должен потерять отложенный шаг')
  await p.getByText(/Шаг плана изменился/).first().waitFor()
  changeStep("agreed")
  await p.reload({waitUntil:'networkidle'})
  await p.getByText(/Шаг 4 плана/).first().waitFor()
  await book.click()
  await p.waitForURL(u=>u.searchParams.has('booked'))
  assert.equal(query(`select count(*) from glow.appointments a join glow.plan_steps s on s.id=a.plan_step_id
    where a.client_id='${ids.client}' and s.position=4 and s.status='booked'`),'1','G01-02 · повтор связан со следующим шагом')
 },true)}finally{await removeCabinetPhotos(user.email);await cleanCabinet(user.email)}
})

test('G03-01 · выход в соседней вкладке скрывает уже показанные данные',async()=>{
 await withTestCabinet('first-a',async a=>withTestCabinet('second-b',async b=>{
  await a.inCabinet(sql=>sql`insert into glow.clients(name) values('Метка Альфа')`)
  await b.inCabinet(sql=>sql`insert into glow.clients(name) values('Метка Бета')`)
  await setup(a,async(p,ctx)=>{
   const mark=p.getByText('Метка Альфа',{exact:true}).first()
   await p.goto('/cabinet/clients',{waitUntil:'networkidle'});await mark.waitFor()
   const q=await ctx.newPage()
   await q.goto('/cabinet',{waitUntil:'networkidle'});await logout(q)
   await authenticate(q,b,false)
   await q.goto('/cabinet/clients',{waitUntil:'networkidle'})
   await q.getByText('Метка Бета',{exact:true}).first().waitFor()
   await p.bringToFront()
   await mark.waitFor({state:'hidden',timeout:3000}).catch(()=>{})
   assert.equal(await mark.isVisible(),false,'Прежняя карточка видна после смены кабинета')
  })
 }))
})

test('G04-01 · старая карточка не меняет анкету и метки',async()=>{
 await withTestCabinet('stale-profile',async user=>{
  const [c]=await user.inCabinet(sql=>sql`insert into glow.clients(name) values('Дилноза') returning id`)
  const path='/cabinet/clients/'+c.id
  const read=async()=> (await user.inCabinet(sql=>sql`select contraindications='Метка аудита' as warning, cardinality(tags) as tags from glow.clients where id=${c.id}`))[0]
  await setup(user,async(p,ctx)=>{
   const old=await ctx.newPage()
   await old.goto(path,{waitUntil:'networkidle'})
   await clickText(old,'Редактировать карточку')
   await old.locator('#profile textarea[name=notes]').fill('Заметка')
   await p.goto(path,{waitUntil:'networkidle'})
   const health=p.locator('#medical-health')
   if(!await health.evaluate(e=>e.open))await health.locator('summary').first().click()
   await health.locator('textarea[name=contraindications]').fill('Метка аудита')
   await button(health,'Сохранить анкету').click()
   await p.waitForURL(u=>u.hash==='#medical-health')
   await user.inCabinet(sql=>sql`update glow.clients set tags=array['VIP'] where id=${c.id}`)
   assert.deepEqual(await read(),{warning:true,tags:1})
   const saved=old.waitForResponse(r=>r.request().method()==='POST'&&new URL(r.url()).pathname===path)
   await button(old,'Сохранить карточку').click()
   await (await saved).finished()
   assert.deepEqual(await read(),{warning:true,tags:1})
   await old.getByText(/Карточка изменилась/).first().waitFor()
  })
 })
})

test('G03-01 · печатный паспорт закрывается вместе с кабинетом',async()=>{
 await withTestCabinet('passport-logout',async user=>{
  const [client]=await user.inCabinet(sql=>sql`insert into glow.clients(name) values('Учебная Альфа') returning id`)
  await setup(user,async(p,ctx)=>{
   const passport=await ctx.newPage()
   await passport.goto('/medical/passport/'+client.id,{waitUntil:'networkidle'})
   const name=passport.getByText('Учебная Альфа',{exact:true}).first()
   await name.waitFor()
   await p.goto('/cabinet',{waitUntil:'networkidle'})
   await logout(p)
   await passport.bringToFront()
   await name.waitFor({state:'hidden',timeout:4500})
   await passport.waitForURL(u=>u.pathname==='/login')
  })
 })
})
