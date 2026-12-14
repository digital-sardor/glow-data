const pw=require('../../../web/node_modules/playwright'),assert=require('node:assert/strict')
;(async()=>{
const eng=process.argv[2]||'chrome',phone=eng==='webkit'
const b=await(phone?pw.webkit.launch():pw.chromium.launch({channel:'chrome'})),p=await b.newPage({viewport:phone?{width:390,height:844}:{width:1580,height:1000}})
const errs=[]
try{
p.on('pageerror',e=>{errs.push(e.message);console.log('ERR',e.message.slice(0,195))})
p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,135))})
p.setDefaultTimeout(10000)
await p.goto('file://'+process.cwd()+'/compare.html')
await p.locator('#load').waitFor({state:'hidden'})
await p.waitForTimeout(650)
const snap=async f=>p.screenshot({path:'/tmp/g11/'+eng+'-'+f+'.jpg',quality:93})
await snap('compare')
let ff=p.frames().slice(1)
console.log('loaded',ff.length,await p.evaluate(()=>list.length))
async function select(view){
 await p.evaluate(s=>go(list.findIndex(e=>e.key===s)),view);await p.waitForTimeout(230)
 console.log(view,await Promise.all(ff.map(f=>f.evaluate(()=>[document.querySelector('.sec.active')?.id,document.body.scrollHeight,document.documentElement.scrollWidth,document.querySelector('.only-plot h4')?.innerText]))))
}
await select('charts.4');await snap('heat')
await select('buttons');await snap('actions')
await ff[1].locator('[data-savebox]').click();await p.waitForTimeout(820)
assert.match(await ff[1].locator('[data-savebox]').innerText(),/закрыт/i)
await select('fields')
await ff[1].locator('#vf-paid').fill('850000')
await select('tables');await snap('ledger')
await select('motion');await snap('motion')
await select('charts-compare.1');await snap('hgroup')
await select('charts.1');await snap('fall')
await p.click('[data-mode=dark]');await p.waitForTimeout(550);await snap('dark')
if(phone){await p.click('[data-side="0"]');await p.waitForTimeout(400);await snap('before')}
console.log('done',eng,errs)
assert.equal(errs.length,0)
}finally{await b.close()}
})()
