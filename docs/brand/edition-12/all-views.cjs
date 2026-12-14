const pw=require('../../../web/node_modules/playwright')
;(async()=>{const b=await pw.chromium.launch({channel:'chrome'}),p=await b.newPage({viewport:{width:1480,height:940}})
try{
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 await p.goto('file://'+process.cwd()+'/compare.html')
 await p.locator('#load').waitFor({state:'hidden'})
 const frames=p.frames().slice(1),items=await p.evaluate(()=>list)
 const bad=[]
 for(const [i,v] of items.entries()){
 await p.evaluate(i=>go(i),i)
 const runs=await Promise.all(frames.map(f=>f.evaluate(async n=>{
 await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
 let e=document.querySelector('body.cab12>iframe')||document.querySelector(n.j!=null?'.only-plot':'main>.active')
 return [e?.getBoundingClientRect().height||0,document.documentElement.scrollWidth-innerWidth]
 },v)))
 if(runs.some(([h,w])=>h<18||w>2))bad.push([v.key,runs])
 }
 console.log('attempted',items.length*2,'bad',JSON.stringify(bad),'errors',errors)
}finally{await b.close()}})()
