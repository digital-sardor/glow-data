import fs from 'node:fs'
import assert from 'node:assert/strict'
const cab=JSON.parse(fs.readFileSync(new URL('../../demo-data/demo-cabinet.json',import.meta.url)))
const sum=(a,k)=>a.reduce((n,o)=>n+o[k],0)
const pct=(a,b)=>Math.round(a*1000/b)/10
export function inspect(raw){
 const g=structuredClone(raw),begin=cab.meta.period.from,end=cab.meta.today
 const closed=cab.visits.filter(v=>v.status==='закрыт'&&v.date<=end).sort((a,b)=>a.date.localeCompare(b.date)),visits=closed.filter(v=>v.date>=begin)
 const keys=g.months.map(m=>m.key)
 const first=new Map()
 for(const v of closed)if(!first.has(v.clientId))first.set(v.clientId,v.date.slice(0,7))
 const members=key=>[...first.keys()].filter(id=>first.get(id)===key)
 const count=(key)=>new Set(visits.filter(v=>v.date.startsWith(key)).map(v=>v.clientId)).size
 const k=g.x.counts,co=g.x.cohorts
 for(let [i,m] of g.months.entries()){
 const n=members(m.key).length
 k[i].newClients=m.newClients=n
 assert.equal(k[i].clients,count(m.key))
 assert.equal(n,g.v8.an.months[i].fresh)
 let r=g.v8.an.tiers[i],list=visits.filter(v=>v.date.startsWith(m.key))
 const ns=[list.filter(v=>v.amount<=g.v8.an.t1).length,list.filter(v=>v.amount>g.v8.an.t1&&v.amount<=g.v8.an.t2).length,list.filter(v=>v.amount>g.v8.an.t2).length]
 const total=list.length
 assert.equal(ns.reduce((a,b)=>a+b),total)
 const exact=ns.map(x=>x*100/total),res=exact.map(Math.floor)
 const order=exact.map((x,i)=>[i,x-res[i]]).sort((a,b)=>b[1]-a[1])
 const missing=100-res.reduce((a,b)=>a+b,0)
 for(let j=0;j<missing;j++)res[order[j][0]]++
 ;[r.cheap,r.mid,r.high]=res;r.counts=ns
 assert.equal(r.cheap+r.mid+r.high,100)
 assert.equal(m.revenue,sum(list,'amount'))
 }
 g.year.newClients=sum(k,'newClients')
 g.x.cohorts=co.map(c=>{
 const ids=members(c.key),idx=keys.indexOf(c.key)
 const counts=keys.slice(idx,idx+6).map(key=>ids.filter(id=>visits.some(v=>v.clientId===id&&v.date.startsWith(key))).length)
 return {...c,size:ids.length,counts,cells:counts.map(v=>Math.round(v/ids.length*100))}
 })
 assert.equal(sum(g.x.cohorts,'size'),34)
 assert.ok(g.x.cohorts.every(r=>r.cells[0]===100))
 assert.equal(g.x.cohorts.at(-1).size,3)
 const current=cab.accruals.filter(r=>r.date>='2026-11-01'&&r.date<=end)
 const previous=cab.accruals.filter(r=>r.date>='2026-10-01'&&r.date<='2026-10-23')
 const by=(arr,key)=>sum(arr.filter(r=>r.serviceId===key),'amount')
 g.x.svcCompare=cab.services.map(s=>{let cur=by(current,s.id),prev=by(previous,s.id);return {id:s.id,name:s.name,cur,prev,change:cur-prev}}).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change))
 assert.equal(sum(g.x.svcCompare,'change'),2950000)
 const active=g.clients.filter(c=>c.visits)
 const days=g.x.days
 const dom=g.v8.an.dom,high=Math.max(...dom.map(r=>r.avg))
 const maxDay=Math.max(...days.map(d=>d.visits))
 const repeats=active.filter(x=>x.visits>1)
 const order=active.toSorted?active.toSorted((a,b)=>b.revenue-a.revenue):[...active].sort((a,b)=>b.revenue-a.revenue)
 const high2=g.services.cur.rows.slice(0,2)
 const briefs={dailyTies:dom.filter(d=>d.avg===high).map(d=>d.day),peak:maxDay,peakCount:days.filter(d=>d.visits===maxDay).length,top5:sum(order.slice(0,5),'revenue'),top2:sum(high2,'revenue'),active:active.length,nVisits:visits.length,from:begin,to:end,frequency:repeats.length,heatTotal:g.heat.cells.flat().reduce((a,b)=>a+b),lastCount:k.at(-1).newClients}
 assert.equal(briefs.heatTotal,visits.length)
 assert.equal(sum(k,'visits'),visits.length)
 assert.equal(briefs.top2,24800000)
 assert.equal(g.year.cashIn-g.year.refunds,g.year.cash)
 assert.equal(g.year.revenue-g.year.cogs,g.year.margin)
 assert.equal(sum(g.stock,'bought')-sum(g.stock,'written'),sum(g.stock,'leftAmount'))
 for(const m of g.months){
 assert.equal(m.revenue-m.cogs,m.margin)
 assert.equal(m.cash-m.dAdvances+m.dDebts,m.revenue)
 }
 assert.equal(g.matched.at(-1).revenue,g.cur.days[22].cumRevenue)
 assert.equal(g.matched.at(-2).revenue,g.prev.days[22].cumRevenue)
 for(let m of g.x.svcMonths)assert.equal(m.parts.reduce((n,v)=>n+v),m.total)
 assert.equal(briefs.active,g.year.clients)
 assert.equal(briefs.frequency,g.x.funnel[1].clients)
 g.brief12=briefs
 fs.writeFileSync(new URL('./audit.json',import.meta.url),JSON.stringify({summary:briefs,change:g.x.svcCompare,first:g.x.counts.map(r=>[r.key,r.clients,r.newClients]),cohorts:g.x.cohorts,tiers:g.v8.an.tiers},null,2))
 console.log(briefs)
 return g
}
