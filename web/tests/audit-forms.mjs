import {test} from 'node:test';
import assert from 'node:assert/strict';
import {base,browserForTest,authenticate} from './local.mjs';
import {withTestCabinet} from './helpers/n2-cabinet.mjs';

const button=(p,name)=>p.getByRole('button',{name,exact:true});
const open=async(p,name)=>{
  const summary=p.locator('summary:visible').filter({hasText:name}).first();
  if (!await summary.evaluate(e=>e.parentElement.open))await summary.click();
};
async function check(label,run){
 await withTestCabinet(label,async u=>{
  const {client,appointment}=await u.inCabinet(async sql=>{
    const [c]=await sql`insert into glow.clients(name,tags) values('Учебная карта',array['VIP']) returning id`;
    const [s]=await sql`insert into glow.services(name,price_sum) values('Уход',800000) returning id`;
    const [a]=await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at) values(${c.id},${s.id},glow.business_date(),'10:00') returning id`;
    await sql`insert into glow.cabinet_prefs(key,value) values('cabinet-tier','pro')`;
    return {client:c.id,appointment:a.id};
  });
  const b=await browserForTest();
  try{
    const c=await b.newContext({baseURL:base.href,locale:'ru-RU',viewport:{width:1280,height:850}});
    c.setDefaultTimeout(8000);
    const p=await c.newPage();
    await authenticate(p,u,false);
    await run(p,u,client,appointment);
  }finally{await b.close()}
 });
}
test('G08-06 G11-01 · зашифрованная причина скидки и сумма после обновления',()=>check('discount-reload',async(p,u,client,id)=>{
  await p.goto('/cabinet/appointments/'+id,{waitUntil:'networkidle'});
  await open(p,'Изменить услугу или цену');
  await p.getByLabel('Скидка, сум',{exact:true}).fill('100000');
  await p.getByLabel('Причина скидки',{exact:true}).fill('Учебная причина');
  await p.waitForTimeout(300);
  const protectedData=await p.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith('glow-close-draft:')).map(k=>localStorage.getItem(k)));
  assert.equal(protectedData.length,1);
  assert.ok(JSON.parse(protectedData[0]).payload);
  assert.ok(!protectedData[0].includes('Учебная причина'));
  await p.reload({waitUntil:'networkidle'});
  await p.getByText(/Вернули несохранённые данные/).waitFor();
  assert.equal(await p.getByLabel('Причина скидки',{exact:true}).inputValue(),'Учебная причина');
}));
test('G08-07 G01-04 · предупреждение об удалении метки и возврат договорённости',()=>check('tag-focus',async(p,u,id)=>{
  await u.inCabinet(sql=>sql`insert into glow.agreements(client_id,note,resolved_on) values(${id},'Повтор',glow.business_date())`);
  const path='/cabinet/clients/'+id;
  await p.goto(path,{waitUntil:'networkidle'});
  await open(p,'Выполненные');
  await button(p,'Вернуть в открытые').click();
  await p.waitForURL(u=>u.hash==='#agreements');
  assert.equal((await u.inCabinet(sql=>sql`select count(*)::int n from glow.agreements where resolved_on is null`))[0].n,1);
  await p.goto(path,{waitUntil:'networkidle'});
  await open(p,'Редактировать карточку');
  await button(p,'Убрать метку VIP').click();
  await p.locator('#profile form[data-unsaved]').waitFor();
}));
test('G04-02 · после переноса старое подтверждение не принимается',()=>check('moved-slot',async(p,u,id,appointment)=>{
  await p.goto('/cabinet/appointments/'+appointment,{waitUntil:'networkidle'});
  await u.inCabinet(sql=>sql`update glow.appointments set scheduled_at='11:45' where id=${appointment}`);
  await button(p,'Подтвердить').click();
  await p.getByText(/Запись изменилась/).first().waitFor();
  assert.equal((await u.inCabinet(sql=>sql`select confirmed_at from glow.appointments where id=${appointment}`))[0].confirmed_at,null);
}));
test('G04-03 · длительность из устаревшей формы не меняет цену',()=>check('catalog-changed',async(p,u)=>{
  const [s]=await u.inCabinet(sql=>sql`select id from glow.services where name='Уход'`);
  await p.goto('/cabinet/settings/services?service='+s.id,{waitUntil:'networkidle'});
  await p.locator('[name=minutes]').fill('55');
  await u.inCabinet(sql=>sql`update glow.services set price_sum=900000 where id=${s.id}`);
  await button(p,'Сохранить услугу').click();
  await p.getByText(/Услуга изменилась/).first().waitFor();
  assert.equal((await u.inCabinet(sql=>sql`select price_sum::int as price from glow.services where id=${s.id}`))[0].price,900000);
}));

for (const action of ['cancel','move','finish']) test('G04-02 · устаревшая запись / '+action,()=>check('slot-'+action,async(p,u,client,id)=>{
  await p.goto('/cabinet/appointments/'+id,{waitUntil:'networkidle'});
  if(action==='cancel') await open(p,'Отменить запись');
  if(action==='move'){
    await open(p,'Перенести запись');
    await p.getByLabel('Новое время',{exact:true}).fill('13:00');
  }
  await u.inCabinet(sql=>sql`update glow.appointments set duration_minutes=95 where id=${id}`);
  const posted=p.waitForResponse(r=>r.request().method()==='POST' && r.url().includes('/appointments/'));
  await button(p,({cancel:'Отменить запись',move:'Перенести',finish:'Завершить'})[action]).click();
  await posted;
  const [row]=await u.inCabinet(sql=>sql`select status,scheduled_at::text as time,duration_minutes,exists(select from glow.visits where appointment_id=${id}) as done from glow.appointments where id=${id}`);
  assert.deepEqual({...row},{status:'booked',time:'10:00:00',duration_minutes:95,done:false});
  await p.getByText(/Запись изменилась/).first().waitFor();
}));

test('G08-08 · массовые метки с разным регистром',()=>check('case-tags',async(p,u,id)=>{
  await u.inCabinet(sql=>sql`insert into glow.clients(name,tags) values('Другая карта',array['Выбор'])`);
  for(const [name,remove] of [['Выбор',false],['выбор',false],['вЫБор',true]]){
    await p.goto('/cabinet/clients',{waitUntil:'networkidle'});
    await button(p,'Выбрать несколько').click();
    await p.getByRole('link',{name:'Учебная карта',exact:true}).click();
    await button(p,'Метка').click();
    const sheet=p.getByRole('dialog',{name:/Метка для/});
    if(remove)await button(sheet,'Снять').click();
    await sheet.getByLabel('Метка',{exact:true}).fill(name);
    await button(sheet,remove?'Снять метку':'Поставить метку').click();
    await sheet.waitFor({state:'hidden'});
    const rows=await u.inCabinet(sql=>sql`select id,tags from glow.clients`);
    assert.deepEqual([...rows.find(r=>r.id===id).tags],remove?['VIP']:['VIP','Выбор']);
    assert.deepEqual([...rows.find(r=>r.id!==id).tags],['Выбор']);
  }
}));
