const pw=require('../../../web/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('fs')
const url=require('url').pathToFileURL(__dirname+'/brandbook-glow-data-v12.html').href
const dir='/tmp/g12'
fs.mkdirSync(dir,{recursive:true})
async function run(engine){
 const b=await (engine==='webkit'?pw.webkit.launch():pw.chromium.launch({channel:'chrome'}))
 try{
 const p=await b.newPage({viewport:{width:engine==='webkit'?390:1520,height:924},reducedMotion:'reduce'})
 let errors=[]
 p.setDefaultTimeout(18000)
 p.on('pageerror',e=>console.log('PAGEERROR',engine,e.message,e.stack)||errors.push(e.message))
 await p.goto(url);await p.evaluate(()=>document.fonts.ready)
 const click=s=>p.locator(s).first().click(),read=s=>p.locator(s).first().textContent()
 const save=async (s,f)=>{await p.locator(s).first().screenshot({path:dir+'/'+engine+'-'+f+'.png'})}
 console.log(engine,await p.evaluate(()=>[document.fonts.check('500 16px Onest'),document.fonts.check('550 36px "Cormorant Garamond"'),document.querySelectorAll('main>.sec').length,document.querySelectorAll('#toc a').length,Array.from(document.querySelectorAll('a[href^="#"],use[href^="#"]')).filter(a=>!document.getElementById(a.getAttribute('href').slice(1))).map(a=>a.getAttribute('href')).slice(0,8)]))
 await click('.topbar [data-hue-pick=burgundy]');await click('[data-set-theme=dark]');await p.waitForTimeout(250)
 await p.screenshot({path:dir+'/'+engine+'-home.png'})
 await save('.x-covers','palettes');await save('#x-practice','live')
 await click('[data-event="2"]');assert.match(await read('#x-course'),/2 из 4/)
 await click('#x-offline');await click('[data-turn="1"]');await click('#x-practice [data-picture]');await p.keyboard.press('Escape')
 await click('[data-turn="2"]');await click('[data-turn="3"]');assert.match(await read('#x-practice'),/Нет связи/)
 await click('[data-turn="3"]');assert.match(await read('#x-practice'),/Приём закрыт/)
 await click('[data-final="1"]');assert.match((await read('#x-ledger')).replace(/\s/g,''),/3600000/)
 for(const id of ['cash','revenue','margin','visits','advances','debts']){
 await click('#kpi [data-k='+id+']')
 assert.equal(await p.locator('#kpi .kd-plot svg .ln').count(),1)
 await click('#kpi .kpi-detail .icon-btn')
 assert.equal(await p.locator('#kpi .kpi-detail').isHidden(),true)
 }
 await click('[data-condition=overdue]');await click('[data-org]');assert(await p.locator('.v-modal[open]').count());await p.keyboard.press('Escape')
 await click('.o12-empty summary');await click('[data-op="2"]');await click('[data-q="directions"]')
 await click('[data-set-theme=light]');await click('.topbar [data-hue-pick=garnet]')
 await save('#screen-client .slot-phone .frame','client')
 await save('#screen-visit .slot-phone .frame','visit')
 await save('#screen-today .slot-phone .frame','today')
 const sc='#screen-close .slot-phone [data-sstate=data] '
 await click(sc+'.stepper [data-d="+"]')
 assert.match(await read(sc+'.x-inv'),/3 из 5/)
 await p.locator(sc+'input[inputmode=numeric]').fill('500000')
 assert.match((await read(sc+'.cta-sum')).replace(/\s/g,''),/1500000/)
 await click(sc+'.app-cta.only-phone .btn-primary');await p.waitForTimeout(700)
 assert.match((await read('#screen-close .slot-phone [data-sstate=empty] .kv')).replace(/\s/g,''),/1500000/)
 await click('#screen-client .slot-phone .x-summary button')
 assert.ok(await p.locator('#screen-client .slot-phone .app-col:first-child').first().getByText('Следующий шаг').first().isVisible())
 await click('#screen-finance .slot-phone .x-kpi');await p.keyboard.press('Escape')
 await click('#screen-today .x-past')
 await click('#screen-today [data-role=sstate] [data-v=error]');await click('#screen-today [data-role=sstate] [data-v=data]')
 if(engine==='chrome'){
 for(const key of ['master','compact','css','fonts','icons','license','cover']){
 const [d]=await Promise.all([p.waitForEvent('download'),click('#delivery [data-file='+key+']')])
 const file=await d.path();assert.ok(fs.statSync(file).size>500);console.log(key,fs.statSync(file).size)
 }
 }
 for(const width of [320,375,390,440,768,900,1024,1280,1440,1728]){
 await p.setViewportSize({width,height:900});await p.waitForTimeout(120)
 console.log(engine,width,await p.evaluate(()=>{
 const all=[...document.querySelectorAll('.sec,.x-hero,.topbar,.x-picker,.app-main,.x-scenario,.x-controls,.x-snap,.x-wave,.x-facts,.x-size,.x-help,.x-portrait,.x-type,.x-led,.x-study,.x-summary,.x-batches')]
 const bad=all.filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>[el.closest('section.sec')?.id,el.className,el.scrollWidth-el.clientWidth])
 return [document.documentElement.scrollWidth,bad.slice(0,10)]
 }))
 }
 assert.equal(errors.length,0);console.log('OK',engine)
 }finally{await b.close()}
}
Promise.allSettled(['chrome','webkit'].map(run)).then(r=>{for(const x of r)if(x.status==='rejected'){console.error(x.reason);process.exitCode=1}})
