import assert from 'node:assert/strict'
import {withTestCabinet} from './helpers/n2-cabinet.mjs'
import {base,browserForTest,authenticate} from './local.mjs'

await withTestCabinet("versioned",async user=>{
 const first=await user.inCabinet(async sql=>{
  const [c]=await sql`insert into glow.clients(name,source) select 'Клиент '||lpad(i::text,3,'0'),case when i%2=1 then 'Сайт' else '' end from generate_series(1,151) i returning id`
  const [plan]=await sql`insert into glow.plans(name,client_id) values('А',${c.id}) returning id`
  const [s]=await sql`insert into glow.services(name,price_sum) values('Проба',50000) returning id`
  await sql`insert into glow.plan_steps(plan_id,service_id,client_id,position) values(${plan.id},${s.id},${c.id},1)`
  return c.id
 })
 const browser=await browserForTest()
 try{
  const page=await browser.newPage({baseURL:base.href})
  await authenticate(page,user,false)
  const read=async (data={})=>{
   const res=await page.request.post('/api/clients/page',{data:{key:'',...data}})
   assert.equal(res.status(),200)
   return res.json()
  }
  const original=await read()
  assert.equal(original.total,151)
  assert.equal((await read({offset:50,revision:original.revision})).append,true)
  await user.inCabinet(async sql=>{
   await sql`insert into glow.charges(client_id,amount_sum,note) values(${first},50000,'Контроль')`
   await sql`select glow.record_payment(${first},glow.business_date(),50000,'cash','receipt',gen_random_uuid())`
  })
  const next=await read({offset:50,revision:original.revision})
  assert.equal(next.append,false,'G09-01 · равные начисление и платёж не сохраняют старую выручку')
  assert.notEqual(next.revision,original.revision)
  await user.inCabinet(sql=>sql`update glow.plans set status='stopped' where client_id=${first}`)
  assert.equal((await read({offset:50,revision:next.revision})).append,false,'изменение плана')
  for(const [src,n] of [['Сайт',76],['Не указан',75]]){
   const key='src='+encodeURIComponent(src)
   const preview=await read({key,preview:true}),full=await read({key})
   assert.equal(preview.count,n);assert.equal(full.total,n)
  }
  console.log("PASS G09-01 G09-02")
 }finally{await browser.close()}
})

await withTestCabinet("imported",async user=>{
  const [c]=await user.inCabinet(sql=>sql`insert into glow.clients(name,phone,tags,birthday,source)
    select case when i<=2 then 'Учебная карта' else 'Карточка '||i end,
      case when i=1 then '900000001' else '' end,array['Выбор'],glow.business_date(),case when i%2=0 then 'Сайт' else '' end
    from generate_series(1,175) i returning id`)
  const browser=await browserForTest()
  try{
    const p=await browser.newPage({baseURL:base.href})
    await authenticate(p,user,false)
    async function read(data){
      const res=await p.request.post('/api/clients/page',{data})
      assert.equal(res.status(),200)
      return res.json()
    }
    for(const key of ['', 'view=table','q=Учебная','q=Vybor','q=0001','q=неттакой','sort=name&dir=desc']){
      const page=await read({key})
      // Selection uses the full query, including contacts. Compare the entire displayed payload.
      const full=await read({key,selecting:true})
      for(const field of ['key','rows','options','counts','balance','sizes','total','preview'])
        assert.deepEqual(page[field],full[field],key+' '+field)
      assert.deepEqual(page.contacts,[])
    }
    const first=await read({key:''})
    const more=await read({key:'',offset:50,revision:first.revision})
    assert.ok(more.append)
    assert.equal(new Set([...first.rows,...more.rows].map(r=>r[0])).size,100)
    await user.inCabinet(sql=>sql`insert into glow.charges(client_id,amount_sum,note) values(${c.id},73000,'Контроль')`)
    const changed=await read({key:'',offset:50,revision:first.revision})
    assert.equal(changed.append,false)
    assert.equal(changed.balance,-73000)
    assert.equal(changed.counts.debt,1)
  }finally{await browser.close()}
})
console.log("PASS imported directory, same-name clients and first ledger change")

// Differential check: selecting requests intentionally use the full, RLS-scoped query.
// Test names with JSON punctuation, offscreen totals, plans, and invalidations.
await withTestCabinet("cold-index",async user=>{
 const browser=await browserForTest()
 try{
  const p=await browser.newPage({baseURL:base.href})
  await authenticate(p,user,false)
  const read=async data=>{
    const response=await p.request.post('/api/clients/page',{data})
    assert.equal(response.status(),200)
    return response.json()
  }
  async function compare(key,fast=true){
    const [page,ref]=await Promise.all([read({key}),read({key,selecting:true})])
    if(fast)assert.ok(page.revision.startsWith('idx-'),"Expected indexed read for "+key)
    for (const field of ['key','rows','options','counts','balance','sizes','total','preview'])
      assert.deepEqual(page[field],ref[field],field+' '+key)
    return page
  }
  const [tail]=await user.inCabinet(async sql=>{
    await sql`insert into glow.clients(name) select 'Альфа '||n from generate_series(1,100) n`
    await sql`insert into glow.clients(name) values('Аброр "А"'),('Алиса ☀')`
    return sql`insert into glow.clients(name,birthday,tags,phone,source) values('Яна',glow.business_date(),array['Сайт'],'901111234','Соцсети') returning id`
  })
  const before=await compare('')
  assert.equal(before.counts.birthday,1)
  await user.inCabinet(async sql=>{
    const [service]=await sql`insert into glow.services(name,price_sum) values('Уход',73000) returning id`
    const [visit]=await sql`insert into glow.visits(client_id,visited_on) values(${tail.id},glow.business_date()-9) returning id`
    await sql`insert into glow.charges(visit_id,client_id,service_id,amount_sum) values(${visit.id},${tail.id},${service.id},73000)`
    await sql`insert into glow.payments(client_id,amount_sum,recorded_on,method) values(${tail.id},30000,glow.business_date(),'cash')`
  })
  const first=await compare('')
  assert.notEqual(first.revision,before.revision)
  assert.equal(first.balance,-43000)
  for(const key of ['view=table','q=Яна','q=Yana','q=1234','q=Сайт','q=Алиса','q=ничего'])await compare(key)
  const all=first.rows.slice()
  for(const offset of [50,100]){
    const page=await read({key:'',offset,revision:first.revision})
    assert.equal(page.append,true)
    all.push(...page.rows)
  }
  assert.equal(all.length,103)
  assert.equal(new Set(all.map(r=>r[0])).size,103)
  await user.inCabinet(sql=>sql`update glow.clients set name='Аарон' where id=${tail.id}`)
  assert.equal((await compare('')).rows[0][0],tail.id)
  await user.inCabinet(sql=>sql`update glow.clients set name='Аарон 2' where id=${tail.id}`)
  assert.equal((await compare('')).rows[0][1],'Аарон 2')
  await user.inCabinet(sql=>sql`update glow.clients set name='АЛИСА ☀' where id=${tail.id}`)
  const names=await compare('q=Алиса')
  assert.equal(names.total,2)
  assert.ok(names.rows.every(r=>r[8]))
  await user.inCabinet(sql=>sql`update glow.clients set name=name||' 2' where name like 'Альфа %'`)
  await compare('q=Альфа')
  await user.inCabinet(sql=>sql`update glow.clients set archived_at=now() where id=${tail.id}`)
  const next=await compare('',false)
  assert.equal(next.total,102)
  assert.ok(!next.revision.startsWith('idx-'))
 }finally{await browser.close()}
})
console.log("PASS cold pages, changing history, birthday, names, debt, rename and archive")
