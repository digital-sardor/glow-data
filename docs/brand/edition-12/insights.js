// Один набор операций и одинаковые интервалы для отчёта, миниатюр и журнала.
function period(){
 if(state.range==='today')return [now,now,shift(now,-1),shift(now,-1)]
 if(state.range==='week')return [shift(now,-6),now,shift(now,-13),shift(now,-7)]
 if(state.range==='oct')return ['2026-10-01','2026-10-31','2026-08-31','2026-09-30']
 return [now.slice(0,8)+'01',now,'2026-10-01','2026-10-19']
}
function summarize(a,b){
 const valid=v=>v.date>=a&&v.date<=b,appointments=live().filter(valid),pay=state.payments.filter(valid)
 const earnings=sum(appointments,'fee'),cost=sum(appointments,'cost'),cash=sum(pay,'amount')
 const clients=new Set(appointments.map(v=>v.c)),newClients=[...clients].filter(id=>!live().some(v=>v.c===id&&v.date<a)).length
 const byService=services.map(s=>{let list=appointments.filter(v=>s.id===v.s);return {s,rev:sum(list,'fee'),cost:sum(list,'cost'),n:list.length}}).sort((a,b)=>b.rev-a.rev)
 let day=a,values=[]
 while(day<=b){
 const vs=appointments.filter(v=>v.date===day),r=sum(vs,'fee'),c=sum(vs,'cost')
 values.push({date:day,cash:sum(pay.filter(p=>p.date===day),'amount'),revenue:r,cost:c,margin:r-c,visits:vs.length})
 day=shift(day,1)
 }
 return {a,b,revenue:earnings,margin:earnings-cost,cost,cash,visits:appointments.length,clients:clients.size,fresh:newClients,returning:clients.size-newClients,byService,appointments,pay,values}
}
function curve(pts){
 if(pts.length===1)return 'M'+pts[0].join(' ')
 const slopes=pts.slice(1).map(([x,y],i)=>(y-pts[i][1])/(x-pts[i][0]))
 const tangent=pts.map((p,i)=>i===0?slopes[0]:i===pts.length-1?slopes.at(-1):slopes[i-1]*slopes[i]<=0?0:2/(1/slopes[i-1]+1/slopes[i]))
 return 'M'+pts[0].join(' ')+pts.slice(1).map(([x,y],i)=>{const [x0,y0]=pts[i],d=(x-x0)/3;return ` C${x0+d} ${y0+d*tangent[i]},${x-d} ${y-d*tangent[i+1]},${x} ${y}`}).join('')
}
const series=(r,k,cumulative=true)=>{let result=0;return r.values.map(v=>cumulative?(result+=v[k]):v[k])}
const metrics={revenue:'Выручка',cash:'Получено',margin:'После затрат',visits:'Приёмы'}
function dif(n,p){
 if(p===0)return pill(n===0?'Без изменений':'Нет базы')
 if(n===p)return pill('Без изменений')
 return pill((n>p?'+':'−')+ratio(Math.abs(n-p),Math.abs(p)),n>p?'ok':'','')
}
function spark(data,n){
 let lo=Math.min(...data),hi=Math.max(...data)
 const point=(v,i)=>[3+114*i/(data.length-1||1),hi===lo?16:29-25*((v-lo)/(hi-lo))]
 let pts=data.map(point)
 if(pts.length===1)return ''
 const d=curve(pts)
 return `<svg class="spark" viewBox="0 0 120 34" preserveAspectRatio="none" aria-hidden="true"><path d="${d} L117 34 H3 Z" fill="currentColor" fill-opacity=".065"/><path d="${d}" stroke="currentColor" stroke-width="1.6" vector-effect="non-scaling-stroke" fill="none"/></svg>`
}
function metricsBar(r,p){
 return `<div class="metrics">${Object.keys(metrics).map((k,i)=>`<button class="metric" data-do="metric:${k}" aria-pressed="${state.metric===k}"><span>${metrics[k]}${I('right',15)}</span><b>${fmtMetric(k,r[k])}</b><span>${dif(r[k],p[k])}${spark(series(r,k,false),i)}</span></button>`).join('')}</div>`
}
function fmtMetric(k,n){return k==='visits'?num(n):money(n)}
function plot(){
 const el=$('#trend');if(!el||!el.clientWidth)return
 const [a,b,c,d]=period(),r=summarize(a,b),p=summarize(c,d),k=state.metric
 const v=series(r,k),u=series(p,k)
 if(v.length===1){el.innerHTML=`<div class="single">${[[a,v[0]],[c,u[0]]].map(([day,n])=>`<div>${split(date(day),'<b>'+fmtMetric(k,n)+'</b>')}<div class="meter"><i style="width:${Math.max(0,n)/Math.max(1,...v,...u)*100}%"></i></div></div>`).join('')}</div>`;return}
 let w=el.clientWidth,h=w<500?184:210,left=k==='visits'?26:39,top=14,bottom=h-24,right=w-15,span=right-left
 const low=Math.min(0,...v,...u),hi=Math.max(1,...v,...u)
 let step=10**Math.floor(Math.log10((hi-low)/4))
 step=[1,2,2.5,5,10].map(z=>z*step).find(z=>z>=(hi-low)/4)||step*10
 if(k==='visits')step=Math.max(1,Math.ceil(step))
 const max=Math.ceil(hi/step)*step,min=Math.floor(low/step)*step
 const xp=i=>left+span*i/(v.length-1),yp=z=>bottom-(bottom-top)*(z-min)/(max-min)
 const ct=(val,i)=>[xp(i),yp(val)]
 const rows=[]
 for(let x=min;x<=max+.01;x+=step)rows.push(x)
 const grid=rows.map(y=>`<path d="M${left} ${yp(y)}H${right}" stroke="var(--line)" stroke-dasharray="${y===0?'none':'2 4'}"/><text x="${left-9}" y="${yp(y)+4}" text-anchor="end">${k==='visits'||y===0?num(y):pretty(y/1e6)}</text>`).join('')
 const n=Math.min(v.length,w<500?5:7)
 const ticks=Array.from({length:n},(_,j)=>Math.round((v.length-1)*j/(n-1))).map(i=>`<text x="${xp(i)}" y="${h-4}" text-anchor="middle">${+r.values[i].date.slice(8)}</text>`).join('')
 const path=curve(v.map(ct))
 el.innerHTML=`<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" aria-hidden="true">
 <defs><linearGradient id="revGlow" x2="0" y2="1"><stop stop-color="var(--series)" stop-opacity=".15"/><stop offset="1" stop-color="var(--series)" stop-opacity=".012"/></linearGradient></defs>
 ${grid}${ticks}
 <path d="${path} L${right} ${yp(0)} H${left} Z" fill="url(#revGlow)"/>
 <path d="${curve(u.map(ct))}" fill="none" stroke="var(--prev)" stroke-width="1.8" stroke-dasharray="4 5" stroke-linecap="round"/>
 <path d="${path}" stroke="var(--series)" stroke-width="2.6" stroke-linecap="round" fill="none"/>
 <path id="cross" stroke="var(--prev)" stroke-dasharray="2 3"/><circle id="dotPrev" r="3.8" fill="var(--paper)" stroke="var(--prev)" stroke-width="2"/><circle id="dotNow" r="5" fill="var(--series)" stroke="var(--paper)" stroke-width="2"/>
 </svg>`
 el.tabIndex=0;el.setAttribute('role','slider');el.setAttribute('aria-valuemin',1);el.setAttribute('aria-valuemax',v.length);el.setAttribute('aria-label','День периода, накопленный итог')
 function select(j){
 const i=selectedDay=Math.max(0,Math.min(j,v.length-1))
 const x=xp(i)
 $('#cross').setAttribute('d',`M${x} ${top} V${bottom}`)
 ;[['#dotNow',v],['#dotPrev',u]].forEach(([id,vals])=>{const circle=$(id);circle.setAttribute('cx',x);circle.setAttribute('cy',yp(vals[i]))})
 const panel=$('#readout')
 panel.innerHTML=`<span><i></i>${date(r.values[i].date,'short')} <b>${fmtMetric(k,v[i])}</b></span><span><i></i>${date(p.values[i].date,'short')} <b>${fmtMetric(k,u[i])}</b></span>`
 el.setAttribute('aria-valuenow',i+1);el.setAttribute('aria-valuetext',panel.innerText)
 }
 function point(e){select(Math.round((e.clientX-el.getBoundingClientRect().left-left)/span*(v.length-1)))}
 el.onpointermove=e=>{if(e.pointerType!=='touch'||e.buttons)point(e)}
 el.onpointerdown=point;el.onpointerleave=e=>{if(e.pointerType==='mouse')select(v.length-1)}
 el.onkeydown=e=>{let i={ArrowRight:selectedDay+1,ArrowLeft:selectedDay-1,Home:0,End:v.length-1}[e.key];if(i!==undefined){e.preventDefault();select(i)}}
 select(selectedDay<0?v.length-1:selectedDay)
}
function rangeBar(){return seg('range',[['today','День'],['week','7 дней'],['month','Ноябрь'],['oct','Октябрь']],state.range,'Период')}
function percentages(vals){
 const n=vals.reduce((s,t)=>s+t,0)
 if(!n)return vals.map(x=>'—')
 const real=vals.map(v=>1000*v/n),parts=real.map(Math.floor)
 const ranked=real.map((v,i)=>[i,v-parts[i]]).sort((a,b)=>b[1]-a[1])
 for(let i=0,rest=1000-parts.reduce((a,b)=>a+b,0);i<rest;i++)parts[ranked[i][0]]++
 return parts.map(q=>(q/10).toFixed(1).replace('.',',')+' %')
}
function topServices(r){
 const shares=percentages(r.byService.map(x=>x.rev))
 const other=shares.slice(5).reduce((sum,x)=>sum+parseFloat(x.replace(',','.')),0)
 return `<div class="pane pad service-rank">${split('<h3>Вклад услуг</h3>',ib('breakdown','expand','Все услуги','tinybtn'))}<p class="muted">По выручке · ${range(r.a,r.b)}</p>
 ${r.byService.filter(s=>s.rev).slice(0,5).map((v,i)=>`<button data-do="serviceReport:${v.s.id}"><span>${v.s.name}<b>${shares[i]}</b></span><span class="meter"><i style="width:${v.rev*100/r.revenue}%"></i></span></button>`).join('')||'<p class="muted">Нет начислений</p>'}${r.byService.filter(s=>s.rev).length>5?btn('breakdown','Остальные услуги · '+other.toFixed(1).replace('.',',')+' %','flat','plus'):''}
 </div>`
}
function periodHeader(n){
 const [a,b,c,d]=period()
 return title(n,range(a,b)+' и '+range(c,d)+(b===now?' · день идёт':''),rangeBar())
}
function journal(r){
 const entries=r.appointments.map(v=>({date:v.date,c:v.c,label:svc(v.s).name,kind:'Услуга',rev:v.fee,cash:0,id:v.id})).concat(r.pay.map(p=>({date:p.date,c:p.c,label:p.type,kind:p.amount<0?'Возврат':'Оплата',cash:p.amount,rev:0,id:p.visit}))).filter(m=>state.table==='all'||m[state.table]!==0).sort((a,b)=>b.date.localeCompare(a.date))
 return `<div class="pane journal"><div class="paneHead"><h3>Операции <small>${entries.length}</small></h3>${seg('table',[['all','Все'],['rev','Начислено'],['cash','Получено']],state.table,'Вид операции')}</div>
 <div class="oprow ophead"><span>Дата</span><span>Клиент</span><span>Операция</span><span>Получено, сум</span><span>Выручка, сум</span></div>
 ${entries.slice(page*7,page*7+7).map(x=>`<button data-do="go:${x.id?'visit/'+x.id:'client/'+x.c+'/cash'}" class="oprow"><time>${date(x.date,'short')}</time><b>${esc(person(x.c).name)}</b><span>${x.label}</span><strong class="${x.cash?'':'na'}">${x.cash?sign(x.cash):'—'}</strong><strong class="${x.rev?'':'na'}">${x.rev?num(x.rev):'—'}</strong></button>`).join('')||empty('list','Нет операций','Измените период или фильтр.')}
 ${pager(entries.length,7)}</div>`
}
function finances(){
 const [a,b,c,d]=period(),r=summarize(a,b),p=summarize(c,d),k=state.metric
 return periodHeader('Финансы')+metricsBar(r,p)+
 `<div class="financegrid"><div class="pane pad trend">
 ${split('<h3>'+metrics[k]+'</h3>',btn('dayValues','Числа','flat','table'))}
 <p class="muted">${a===b?'Итог дня':'Накопленный итог'+(k==='visits'?'':' · млн сум')}</p>
 <div id="trend"></div><div id="readout"></div>
 </div>${topServices(r)}</div>
 <button class="net" data-do="net">${I('info',18)}<span>${r.revenue===r.cash?'Получено столько же, сколько начислено.':(r.revenue>r.cash?'Выручка выше поступлений':'Получено больше выручки')+' на <b>'+money(Math.abs(r.revenue-r.cash))+'</b>'}</span><span>Сверить</span>${I('right',17)}</button>
 ${journal(r)}`
}
function analytics(){
 const [a,b,c,d]=period(),r=summarize(a,b),p=summarize(c,d)
 const hours=Array.from({length:11},(_,i)=>9+i)
 const matrix=Array.from({length:7},(_,i)=>hours.map(k=>r.appointments.filter(v=>((dateObj(v.date).getUTCDay()+6)%7)===i&&+v.time.slice(0,2)===k).length))
 const top=Math.max(...matrix.flat()),idx=matrix.flat().indexOf(top)
 const observed=matrix.map((_,i)=>r.values.filter(z=>((dateObj(z.date).getUTCDay()+6)%7)===i).length)
 const wd=['Пн','Вт','Ср','Чт','Пт','Сб','Вс']
 const current=r.byService.map(u=>({...u,change:u.rev-p.byService.find(v=>v.s.id===u.s.id).rev})).sort((a,b)=>Math.abs(b.change)-Math.abs(a.change))
 const high=Math.max(1,...current.map(m=>Math.abs(m.change)))
 const delta=r.revenue-p.revenue
 const avr=rr=>rr.visits?money(rr.revenue/rr.visits):'—'
 return periodHeader('Аналитика')+
 `<div class="analysis"><div class="pane pad movers"><h3>Что изменило выручку</h3><p class="muted">Относительно ${range(c,d)}</p><div class="major">${sign(delta)} сум ${dif(r.revenue,p.revenue)}</div>
 ${current.filter(u=>u.change!==0).map(u=>`<button data-do="serviceReport:${u.s.id}"><span>${u.s.name}</span><span class="variance"><i style="width:${Math.abs(u.change)/high*50}%" class="${u.change<0?'minus':''}"></i></span><b>${sign(u.change)}</b></button>`).join('')||'<p class="muted">По услугам без изменений.</p>'}
 <div class="caption">Слева снижение, справа рост · сум</div></div>
 <div class="stack"><div class="pane pad"><h3>Кто пришёл</h3><div class="major">${r.clients} <small>клиентов</small></div>
 <div class="splitbar"><i style="width:${r.fresh/Math.max(1,r.clients)*100}%"></i></div>${row('Впервые',r.fresh)+row('Уже были раньше',r.returning)}<div class="caption">По первому завершённому визиту</div></div>
 <div class="pane pad"><h3>Средний чек</h3><div class="major">${avr(r)}</div><p class="muted">В прошлом периоде · ${avr(p)}</p>${row('Визиты',r.visits+' / ранее '+p.visits)}${row('Выручка',money(r.revenue))}</div></div>
 <div class="pane pad heatPanel"><h3>Загрузка по времени</h3><p class="muted">Число визитов по часу начала. Точка — ни одного. Прочерк — такого дня в периоде нет.</p>
 <div class="heatGrid"><span></span>${hours.map(h=>'<span>'+h+'</span>').join('')}${matrix.map((ar,i)=>'<strong>'+wd[i]+'</strong>'+ar.map((n,j)=>`<button ${!observed[i]?'disabled':''} aria-label="${wd[i]}, ${hours[j]}:00, визитов ${n}" data-do="heat:${i}:${j}" data-level="${n?Math.ceil(n/top*4):0}">${observed[i]?n||'·':'—'}</button>`).join('')).join('')}</div><div class="caption" id="heatNote" role="status">${top?'Один из пиков · '+wd[Math.floor(idx/hours.length)]+' в '+hours[idx%hours.length]+':00 · визитов '+top:'Визитов нет'}</div></div>
 </div>`
}
