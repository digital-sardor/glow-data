const pw=require('../../../web/node_modules/playwright'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const read=async(b,v,w)=>{
 const p=await b.newPage({viewport:{width:w,height:900},reducedMotion:'reduce'}),issues=[]
 p.on('pageerror',e=>issues.push(e.message))
 await p.goto(require('url').pathToFileURL(path.resolve('../edition-'+v+'/brandbook-glow-data-v'+v+'.html')).href+'?shot=1&theme=light&hue=garnet')
 await p.evaluate(()=>document.fonts.ready);await p.waitForTimeout(700)
 const result=await p.evaluate(async()=>{
 const boxes={}
 const measure=(k,a)=>{if(!a)throw Error(k);boxes[k]=Math.round(a.getBoundingClientRect().height)}
 const pick=id=>document.querySelector(id)
 for(let id of ['fields','buttons','motion','tables','domain','icons','kpi','photos','period','reference','charts','charts-compare','charts-time','charts-stock','charts-progress','clients-area','stock-area','feedback','navigation','loading','states','profile','errors','overlays','layout-rules','screen-close','screen-client','screen-visit','screen-today','screen-finance','practice','course-ledger'])measure(id,pick('#'+id))
 for(let [k,s] of Object.entries({payment:'#field-lab',actions:'#button-lab',journal:'.tbl[data-table=ops]',stats:'#kpi-main',typeSize:'#vf-paid'}))measure(k,pick(s))
 const extra={bodyFont:getComputedStyle(document.body).fontSize,amountFont:getComputedStyle(pick('#vf-paid')).fontSize,touch:pick('[data-savebox]').offsetHeight}
 const plots=[]
 for(const [i,c] of G11.charts.entries()){
 const panel=c.closest('[data-panel]')
 if(panel&&panel.hidden){panel.closest('[data-tabs]').querySelector('button[data-v="'+panel.dataset.panel+'"]').click();await new Promise(r=>setTimeout(r,180))}
 const h=Math.round(c.getBoundingClientRect().height)
 const has=!!c.querySelector('.cc-plot svg,.cc-plot table,.cc-plot button,.cc-plot .sk-list,.cc-plot .plan,.cc-plot .bal,.cc-plot .rank,.cc-plot .fun,.cc-plot .bul,.cc-plot .cal,.cc-plot .v-water')
 const texts=[...c.querySelectorAll('svg text')].filter(t=>t.getBoundingClientRect().width>0)
 const touches=[]
 for(let a=0;a<texts.length;a++)for(let j=0;j<a;j++){
 const m=texts[a].getBoundingClientRect(),n=texts[j].getBoundingClientRect()
 if(Math.min(m.right,n.right)-Math.max(m.left,n.left)>2&&Math.min(m.bottom,n.bottom)-Math.max(m.top,n.top)>2)touches.push([texts[a].textContent,texts[j].textContent])
 }
 plots.push({id:i,h,has,touches})
 }
 return {boxes,plots,extra}
 })
 await p.close()
 assert.equal(issues.length,0);assert.equal(result.plots.length,31)
 return result
}
;(async()=>{
 const b=await pw.chromium.launch({channel:'chrome'})
 try{const full={}
 for(const w of [390,1440]){
 const old=await read(b,11,w),cur=await read(b,12,w)
 const calc=(a,c)=>[a,c,+(100*(1-c/a)).toFixed(1)]
 const cards=cur.plots.map((p,i)=>calc(old.plots[i].h,p.h))
 const main=['charts','charts-compare','charts-time','charts-stock','charts-progress']
 const total=x=>main.reduce((s,k)=>s+x.boxes[k],0)
 const sectionDiff=Object.fromEntries(Object.keys(cur.boxes).map(k=>[k,calc(old.boxes[k],cur.boxes[k])]))
 console.log(w,'5 chapters',calc(total(old),total(cur)),'minHeight',cur.extra,old.extra,'tighter',cards.filter(x=>x[2]>0).length)
 console.log('issues',cur.plots.filter(p=>!p.h||!p.has||p.touches.length).map(p=>[p.id,p.has,p.touches.flat().slice(0,6)]))
 console.log('metrics',Object.fromEntries(['fields','buttons','stats','journal','charts'].map(s=>[s,sectionDiff[s]])))
 full[w]={sections:sectionDiff,cards,old,cur,total:calc(total(old),total(cur))}
 }
 fs.writeFileSync('measurements.json',JSON.stringify(full,null,2))
 }finally{await b.close()}
})()
