import assert from 'node:assert/strict'
import {test} from 'node:test'
import {base,authenticate,browserForTest,localTLS} from './local.mjs'
import {withAdminBrowser} from './n3-admin-browser-fixture.mjs'
import {withDemoCabinet} from './helpers/n2-layout-fixture.mjs'
const hit=e=>{const r=e.getBoundingClientRect();return e.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))}
test('Проверки телефона',async t=>{
 await withAdminBrowser(async({context})=>{
  const p=await (await context(375)).newPage()
  await p.goto('/admin/cabinets',{waitUntil:'networkidle'})
  await t.test('G05-08 · поиск и таблица',async()=>{
   for(const width of [320,375,402,440]){
    await p.setViewportSize({width,height:800})
    const toggle=p.getByRole('button',{name:'Таблица',exact:true})
    await toggle.waitFor()
    assert.ok(await toggle.evaluate(hit),String(width))
   }
  })
  await t.test('G02-05 · Ещё',async()=>{
   await p.locator('.adm-more summary').click()
   const links=p.locator('.adm-more-panel a:visible')
   await links.first().waitFor()
   assert.ok((await links.evaluateAll(a=>a.map(e=>e.offsetHeight))).every(h=>h>=44))
  })
 })
 await withDemoCabinet('audit-screen',async user=>{
  const b=await browserForTest()
  try{
   const p=await b.newPage({baseURL:base.href,...localTLS(base),isMobile:true,hasTouch:true,viewport:{width:402,height:874},locale:'ru-RU'})
   p.setDefaultTimeout(10000)
   await authenticate(p,user,false)
   await p.goto('/cabinet/analytics',{waitUntil:'networkidle'})
   await p.getByRole('tab',{name:'Дни месяца'}).click()
   const heat=p.locator('.heat-grid:visible').first()
   await heat.waitFor()
   await t.test('G02-02 · один вход по Tab',async()=>{
    assert.equal(await heat.locator('button').evaluateAll(a=>a.filter(e=>e.tabIndex===0).length),1)
   })
   await t.test('G02-03 · видимый фокус',async()=>{
    await heat.locator('button').first().focus()
    for(let i=0;i<25;i++)await p.keyboard.press('ArrowRight')
    for(let i=0;i<24;i++){
     await p.keyboard.press('ArrowLeft')
     const r=await p.evaluate(()=>{
      const cell=document.activeElement
      return cell.getBoundingClientRect().left-cell.parentElement.querySelector('.heat-label').getBoundingClientRect().right
     })
     assert.ok(r>=-1)
    }
   })
   await p.getByRole('tab',{name:'Цены',exact:true}).click()
   await p.locator('#panel-prices').getByRole('button',{name:'Таблица'}).click()
   await t.test('G02-07 · видимый месяц',async()=>{
    assert.ok(await p.locator('#panel-prices .an-table-wrap').first().evaluate(el=>{
     el.scrollLeft=el.scrollWidth
     return el.querySelector('tbody td').getBoundingClientRect().left>=el.getBoundingClientRect().left-1
    }))
   })
  }finally{await b.close()}
 })
})

test('G10-01 · переход на медленной сети сразу заметен',async()=>{
 const b=await browserForTest()
 try{
  const p=await b.newPage({baseURL:base.href,viewport:{width:375,height:812},isMobile:true,hasTouch:true})
  p.setDefaultTimeout(7000)
  await p.route('**/register*',async r=>{
    await new Promise(resolve=>setTimeout(resolve,1500))
    await r.continue().catch(()=>{})
  })
  await p.goto('/login',{waitUntil:'domcontentloaded'})
  const link=p.locator('a[href="/register"]')
  await link.waitFor()
  await p.waitForTimeout(230)
  const click=link.click()
  await link.getByText('Открываем…',{exact:true}).waitFor({timeout:1000})
  await click
  await p.waitForURL(u=>u.pathname==='/register')
 }finally{await b.close()}
})
