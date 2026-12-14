const pw=require('../../../web/node_modules/playwright'),fs=require('fs'),path=require('path')
const dir='/tmp/g12/'
fs.mkdirSync(dir,{recursive:true})
;(async()=>{
const width=Number(process.argv[2]||1440),theme=process.argv[3]||'light'
const b=await (width<700?pw.webkit.launch():pw.chromium.launch({channel:'chrome'})),p=await b.newPage({viewport:{width,height:width<700?844:940},reducedMotion:'reduce'})
p.on('pageerror',e=>console.log('ERR',e.message,e.stack.slice(0,85)))
try{
await p.goto(require('url').pathToFileURL(path.resolve('workspace.html')).href+'?theme='+theme)
await p.evaluate(()=>document.fonts.ready)
for(let slug of ['day','money','reports','clients','client/c-01','visit/v-0003','close/v-0003','stock','tasks','services','profile']){
 await p.evaluate(slug=>setRoute(slug),slug)
 await p.waitForTimeout(90)
 let bad=await p.evaluate(()=>[document.documentElement.scrollWidth,[...document.querySelectorAll('#desk *,#rail *,header *')].filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+3&&getComputedStyle(el).overflowX!=='auto'&&!el.closest('svg')).map(e=>[e.className,e.scrollWidth-e.clientWidth]).slice(0,7)])
 console.log(slug,bad)
 await p.screenshot({path:dir+width+theme+slug.split('/')[0]+'.png'})
}
}finally{await b.close()}
})()
