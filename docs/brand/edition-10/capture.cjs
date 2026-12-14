const fs=require('fs'),path=require('path'),pw=require('../../../web/node_modules/playwright')
const dir=process.argv[2]||'/tmp/glow-review'
fs.mkdirSync(dir,{recursive:true})
const scenes=['today','visit','close','client','finance']
async function capture(version,mode,hue){
 let page=await browser.newPage({viewport:{width:1600,height:1000},reducedMotion:'reduce'})
 page.on('pageerror',e=>console.log('ERROR',e.message))
 await page.goto('file://'+path.resolve(version===9?'../brandbook-glow-data-v9.html':'brandbook-glow-data-v10.html')+'?shot=1&theme='+mode+'&hue='+hue)
 await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(500)
 const id=version===9?'old':hue
 let shot=(scene,device)=>dir+'/'+[id,mode,scene,device].join('-')+'.webp'
 async function save(l,name){const bytes=await l.screenshot({type:'png',timeout:5000});require('child_process').execFileSync('cwebp',['-quiet','-q','91','-o',name,'--','-'],{input:bytes,timeout:10000,killSignal:'SIGKILL'})}
 console.log(id,mode,await page.evaluate(()=>[document.querySelectorAll('main>.sec').length,document.querySelectorAll('symbol').length,document.querySelectorAll('[data-chart]').length,document.querySelectorAll('.ref-table tbody tr').length,document.querySelectorAll('.frame').length,document.querySelectorAll('.nt-screens img').length]))
 await page.screenshot({path:dir+'/'+id+'-'+mode+'-cover.png'})
 await page.addStyleTag({content:'.frames{display:block!important}.frame-slot{display:block!important}.frame{border-radius:0!important;box-shadow:none!important}.frame-in{transform:none!important}.frame[data-kind=phone]{width:440px!important;height:956px!important}.frame[data-kind=laptop]{width:1280px!important;height:800px!important}.topbar,.rail{visibility:hidden}.book{display:block!important}main{padding:0!important}.screen-demo>.stage{padding:0!important}main>.sec{max-width:1400px!important}'})
 for(const name of scenes)for(const device of ['phone','laptop']){
 let f=page.locator('#screen-'+name+' .slot-'+device+' .frame').first()
 await f.scrollIntoViewIfNeeded();await page.waitForTimeout(125)
 await save(f,shot(name,device))
 }
 await page.close()
}
let browser
;(async()=>{browser=await pw.chromium.launch({channel:'chrome'});try{for(let c of process.argv.slice(3))for(let mode of ['light','dark'])await capture(c==='old'?9:10,mode,c)}finally{await browser.close()}})()
