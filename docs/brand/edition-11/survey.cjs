const pw=require('../../../web/node_modules/playwright'),fs=require('fs'),path=require('path')
const v=process.argv[2]||'11',base='/tmp/g11/',mode=process.argv[3]||'light',width=+(process.argv[4]||1520),out=base+v+mode+width
fs.mkdirSync(out,{recursive:true})
const primary=['icons','motion','buttons','fields','details','navigation','overlays','layers','photos','domain','states','reference','kpi','tables','period','profile','onboarding','feedback','loading','errors','clients-area','analytics-area','stock-area','practice','course-ledger','operator','screen-today','screen-visit','screen-close','screen-client','screen-finance','responsive','rules-test']
;(async()=>{
const b=await pw.chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width,height:1190},reducedMotion:'reduce'})
try{
p.on('pageerror',e=>console.log('ERROR',e.message))
await p.goto('file://'+path.resolve('../edition-'+v+'/brandbook-glow-data-v'+v+'.html?shot=1&theme='+mode))
await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(450)
const items=await p.evaluate((primary)=>{
 let list={}
 for(let sec of document.querySelectorAll('main>.sec')){
 let r=sec.getBoundingClientRect(),after=sec.querySelector('.sec-head')?.getBoundingClientRect().bottom
 if(primary.includes(sec.id)) list[sec.id]=[r.x,after+12,r.width,Math.min(1020,r.bottom-after-34)]
 if(sec.id.startsWith('chart')||sec.id==='analytics-area')sec.querySelectorAll('figure.cc').forEach((c,i)=>{let z=c.getBoundingClientRect();if(z.width)list[sec.id+'_'+i]=[z.x,z.y,z.width,z.height]})
 }
 return list
},primary)
let files=[]
for(let [id,[x,y,w,h]] of Object.entries(items)){
if(h<5||w<5)continue
await p.evaluate(y=>scrollTo(0,y), Math.floor(y));const pos=await p.evaluate(()=>scrollY);await p.screenshot({path:out+'/'+id+'.jpg',clip:{x:Math.round(x),y:Math.max(0,Math.round(y-pos)),width:Math.round(w),height:Math.round(h)},quality:86,timeout:8000});files.push(id)
}
console.log(out,files.length)
let t=await b.newPage({viewport:{width:1440,height:980}})
for(let i=0;i<files.length;i+=12){
const html='<style>body{margin:0;background:#c7c2be;display:grid;grid-template-columns:repeat(4,1fr);gap:4px;font:12px system-ui}div{background:white;text-align:center;height:322px}img{display:block;object-fit:contain;width:100%;height:302px}</style>'+files.slice(i,i+12).map(f=>'<div>'+f+'<img src="data:image/jpeg;base64,'+fs.readFileSync(out+'/'+f+'.jpg').toString('base64')+'"></div>').join('')
await t.setContent(html);await t.screenshot({path:out+'/'+i+'.jpg',quality:90})
}
}finally{await b.close()}
})()
