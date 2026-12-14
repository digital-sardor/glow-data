const pw=require('../../../web/node_modules/playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const url=require('node:url').pathToFileURL(path.join(__dirname,'workspace.html')).href
const out='/tmp/g12'
fs.mkdirSync(out,{recursive:true})
async function test(eng){
 const phone=eng==='webkit',b=await (phone?pw.webkit.launch():pw.chromium.launch({channel:'chrome'}))
 const p=await b.newPage({viewport:phone?{width:390,height:844}:{width:1440,height:960},hasTouch:phone,reducedMotion:'reduce'})
 let errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(5200)
 const l=s=>p.locator(s).first(),click=name=>l('[data-do="'+name+'"]:visible').click(),expect=async text=>assert((await p.locator('body').innerText()).replace(/\s/g,'').includes(text.replace(/\s/g,'')),text)
 const route=async n=>{await p.evaluate(s=>go(s),n);await p.waitForFunction(s=>location.hash==='#'+s&&route===s.split('/')[0],n)}
 const verify=async done=>assert.deepEqual(await p.evaluate(()=>[balance('c-01'),qty(batch('b-0002')),live().length,historyFor('c-01').length,summarize(now,now).cash,summarize(now,now).revenue,state.saved]),done?[1e6,4,403,3,800000,1800000,1]:[2e6,5,402,2,800000,800000,0])
 try{
 await p.goto(url);await p.evaluate(()=>document.fonts.ready)
 await verify(false)
 await click('pick:v-0003')
 await p.waitForSelector('.visit-actions')
 await click('snap:v-0003');await click('photoSet:v-0003:before')
 await click('go:close/v-0003');await p.waitForSelector('#paid')
 await click('qty:1');await expect('Останется 3 из 5');await click('qty:-1')
 await p.fill('#paid','1000000001');assert(await l('[data-do="commit:v-0003"]').isDisabled())
 await p.fill('#paid','500000');await expect('1 500 000');await p.fill('#paid','0')
 await p.reload();await p.waitForSelector('#paid');assert.equal(await p.evaluate(()=>state.drafts['v-0003'].before),true)
 await click('commit:v-0003');await p.waitForSelector('#desk .backline .pill');await p.waitForFunction(()=>route==='visit')
 await verify(true)
 await p.evaluate(()=>commit(visit('v-0003')));await verify(true)
 await route('client/c-01/plan');await expect('10–17');await route('stock');await click('lots:p-ha');await expect('4 из 5');await p.keyboard.press('Escape')
 await route('money');await click('range:today');await expect('1 800 000');await click('net');await expect('1 000 000');await p.keyboard.press('Escape')
 await click('range:month');await click('metric:cash');await p.locator('#trend').focus();await p.keyboard.press('Home');assert.equal(await l('#trend').getAttribute('aria-valuenow'),'1')
 await click('dayValues');await p.keyboard.press('Escape')
 await route('reports');await click('range:week')
 await route('tasks');await click('taskfilter:next');await expect('Дилноза')
 await route('clients');await p.fill('#filter','Дилн');await expect('Дилноза')
 await click('new');await p.fill('[name=time]','14:00');await p.click('#inputForm button[type=submit]');await expect('Пересечение')
 await p.fill('[name=date]','2026-12-10');await p.fill('[name=time]','11:30');await p.click('#inputForm button[type=submit]');await p.waitForSelector('.agenda')
 await expect('10 декабря');await verify(true)
 await click('find');await p.fill('#query','клиен');await p.keyboard.press('Escape')
 await route('profile');await click('reset');await click('resetOk');await p.waitForSelector('.agenda')
 await verify(false)
 console.log(eng,'connected flow OK')
 let bad=[]
 for(let w of [320,375,390,440,760,860,900,1024,1180,1280,1440,1728]){
 await p.setViewportSize({width:w,height:890})
 let over=await p.evaluate(()=>{
 const a=[]
 for(let route of ['day','money','reports','clients','client/c-01','visit/v-0003','close/v-0003','stock','tasks','services','profile']){
 setRoute(route)
 const bad=[...document.querySelectorAll('#desk *,#bar *,#dock *')].filter(e=>e.clientWidth&&e.scrollWidth>e.clientWidth+3&&!e.closest('svg')&&getComputedStyle(e).overflowX!=='auto').slice(0,4).map(e=>[e.className,e.scrollWidth-e.clientWidth])
 if(bad.length||document.documentElement.scrollWidth>innerWidth)a.push([route,document.documentElement.scrollWidth-innerWidth,bad])
 }
 return a
 })
 if(over.length)bad.push([w,over])
 }
 console.log(eng,'overflow',JSON.stringify(bad).slice(0,2000),'runtime',errors)
 assert(!errors.length);assert(!bad.length)
 }finally{await b.close()}
}
test(process.argv[2]||'chrome')
