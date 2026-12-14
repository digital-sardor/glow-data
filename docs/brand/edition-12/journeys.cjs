const pw=require('../../../web/node_modules/playwright'),assert=require('node:assert/strict'),fs=require('node:fs')
const url=require('url').pathToFileURL(__dirname+'/brandbook-glow-data-v12.html').href
async function run(engine){
 const b=await(engine==='webkit'?pw.webkit.launch():pw.chromium.launch({channel:'chrome'}))
 let phone=engine==='webkit',errs=[],log=[]
 const p=await b.newPage({viewport:phone?{width:390,height:844}:{width:1536,height:1000},hasTouch:phone,reducedMotion:'no-preference'})
 try{
 p.on('pageerror',e=>{console.log('PAGEERROR',engine,e.message,e.stack.slice(0,140));errs.push(e.message)})
 p.setDefaultTimeout(4700)
 const l=k=>p.locator(k).first(),click=k=>l(k).click(),fill=(k,v)=>l(k).fill(v),txt=async k=>(await l(k).innerText()).replace(/\s+/g,'')
 await p.goto(url);await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(500)
 async function test(name,fn){try{await fn();log.push(name);console.log(engine,name,'OK')}catch(e){console.log(engine,'FAILED',name,e.message.slice(0,1100));errs.push(name);await p.keyboard.press('Escape');await p.evaluate(()=>document.querySelectorAll('dialog[open]').forEach(d=>d.close()))}}
 await test('states',async()=>{
 assert.equal(await p.locator('[data-probe]').count(),35)
 assert.deepEqual(await p.evaluate(()=>G11.catalog.filter(([id,s])=>!document.querySelector('#'+id+' '+s)).map(a=>a[1])),[])
 await click('[data-probe="6"]');await click('#v-where .btn')
 await click('#states [data-idx="6"]');assert.equal(await p.locator('#states .atlas-pane:first-child .atlas th[scope=row]').count(),9)
 })
 await test('fields',async()=>{
 await fill('#vf-find','Дил');await click('#fields [data-id="c-01"]')
 await fill('#vf-paid','800000');assert.match(await txt('#v-price'),/Коплате0сум/)
 await fill('#vf-paid','1200000');assert.match(await txt('#v-price'),/аванс400000/)
 await fill('#vf-paid','-8');assert.equal(await l('#vf-paid').getAttribute('aria-invalid'),'true')
 await click('[data-vact=over]');assert.match(await txt('#vhelp-return'),/200000/)
 await fill('#vf-tel','998905550101');assert.equal((await l('#vf-tel').inputValue()).replace(/\D/g,''),'998905550101')
 })
 await test('saving',async()=>{
 await click('[data-fail]');await l('[data-savebox]').dblclick();await p.waitForTimeout(810)
 assert.match(await txt('[data-savebox]'),/Повторить/)
 await click('[data-savebox]');await p.waitForTimeout(840);assert.equal(await l('[data-savebox]').isDisabled(),true)
 await click('[data-breset]');assert.equal(await l('[data-savebox]').isDisabled(),false)
 await click('[data-vact=book]');await click('dialog[open] [data-vact=ok]');assert.match(await txt('dialog[open]'),/подготовлена/);await p.keyboard.press('Escape')
 })
 await test('feedback',async()=>{
 await click('#feedback [data-retry-banner]');await p.waitForTimeout(650);assert.match(await txt('#feedback'),/Связьвосстановлена/)
 await click('[data-refetch-run]');await p.waitForTimeout(760);assert.match(await txt('[data-refetch]'),/47350000/)
 })
 await test('layers',async()=>{
 await click('#overlays [data-sheet-open]');await p.keyboard.press('Escape')
 assert.ok(await p.evaluate(()=>document.activeElement.hasAttribute('data-sheet-open')))
 await click('#layers [data-fl-open]');await p.keyboard.press('Escape')
 await click('#photos [data-vact="50"]');await l('#photos .ba').focus();await p.keyboard.press('ArrowLeft');await p.waitForTimeout(930)
 assert.equal(await l('#photos .ba').getAttribute('aria-valuenow'),'48')
 })
 await test('plots',async()=>{
 let rows=await p.evaluate(async()=>{
 const out=[]
 for(let [i,c] of G11.charts.entries()){
 const panel=c.closest('[data-panel]');if(panel&&panel.hidden)panel.closest('[data-tabs]').querySelector('[data-v="'+panel.dataset.panel+'"]').click()
 await new Promise(r=>requestAnimationFrame(r))
 const t=c.querySelector('[data-readings]'),m=c.querySelector('.cc-table')
 t.click();if(!m||!m.getBoundingClientRect().height||!m.querySelector('tbody tr'))out.push([i,'table'])
 t.click()
 const d=c.querySelector('[data-focusgraph]');d.click()
 if(!document.querySelector('.v-chart-dialog[open] figure.cc'))out.push([i,'dialog'])
 document.querySelector('.v-chart-dialog[open]').close()
 await new Promise(r=>setTimeout(r,35))
 if(!c.isConnected)out.push([i,'removed'])
 }
 return out
 })
 assert.deepEqual(rows,[]);assert.equal(await p.locator('figure[data-graph]').count(),31)
 })
 await test('graph-actions',async()=>{
 await click('#v-plot-2 [data-v=cash]');await p.waitForTimeout(140);assert.match(await txt('#v-plot-2 .v-meter'),/33700000/);assert.match(await txt('#v-plot-2 .v-answer'),/2950000/)
 await l('.v-meter input').focus();await p.keyboard.press('Home');assert.match(await txt('.v-meter'),/^1ноября/)

 await click('#v-plot-4 .heat-c:visible');assert.match(await txt('#v-plot-4 .v-answer'),/Пн·10:00Визитовзапериод—2/)
 await click('#v-plot-12 [data-series]');await click('#v-plot-12 .v-all-series')
 await click('#v-plot-23 .sk-list li');assert.ok(await l('dialog[open]').isVisible());await p.keyboard.press('Escape')
 })
 await test('operations',async()=>{
 const tbl='[data-table=ops] '
 await click(tbl+'[data-row]');assert.match(await txt('.v-totals'),/Выбрано1из74/)
 await click(tbl+'[data-kind="Аванс"]')
 assert.match(await txt('.tbl-bulk'),/внефильтра1/)
 await click(tbl+'[data-inspect]');await p.keyboard.press('Escape');await click(tbl+'[data-clear]')
 assert.match(await txt('.v-totals'),/Пофильтру1из74/)
 await click(tbl+'[data-kind="Все"]')
 await click(tbl+'tr.r .c-exp:visible,'+tbl+'tr.r .strong:visible')
 await click(tbl+'tr.x.on [data-act=reverse]');assert.match(await txt('dialog[open]'),/Итогдвухзаписей0сум/);await p.keyboard.press('Escape')
 await fill('[data-q]','Дилноза');assert.match(await txt('.v-totals'),/Пофильтру/)
 })
 await test('areas',async()=>{
 for(const key of ['c','st']){
 await click('[data-'+key+'-id]')
 if(phone){assert.ok(await l('dialog[open]').isVisible());await p.keyboard.press('Escape')}
 else await click('[data-'+key+'-close]')
 }
 await click('[data-st-receive]');assert.match(await txt('dialog[open]'),/500000/);await p.keyboard.press('Escape')
 })
 await test('motion',async()=>{
 await click('#motion [data-motion="4"]')
 await p.keyboard.press('Tab')
 assert.equal(await p.evaluate(()=>G11.still()),true)
 await p.emulateMedia({reducedMotion:'reduce'})
 await click('#motion [data-motion="4"]')
 assert.equal(await p.evaluate(()=>document.getAnimations().filter(a=>a.playState==='running').length),0)
 })
 console.log('FINAL',engine,log.length,errs)
 assert.equal(errs.length,0)
 }finally{await b.close()}
}
run(process.argv[2]||'chrome')
