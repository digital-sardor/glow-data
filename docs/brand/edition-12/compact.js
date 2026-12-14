;(()=>{
const {$,$$,fmt}=GDK,{charts,I,esc,cash,modal,table}=G11,{spec}=P12
const g=window.GD,usd=s=>s.replace(/(\d) (?=\d{3}\b|сум|%)/g,'$1 ')
const labelMoney=n=>(n>0?'+':'')+cash(n)
const chips=['Декабрь 2025 — ноябрь 2026 · млн сум','1–23 ноября · млн сум','1–23 ноября и октября · млн сум','1–23 ноября · доля и сумма','День и время начала · 12 месяцев','Курс Дилнозы · на 23 ноября','Ревиталь HA · по 5 единиц в партии','Дилноза · после третьего визита','Визит 10 ноября · срок 17 ноября','Декабрь — 23 ноября · сум','Июнь — 23 ноября · млн сум','1–23 ноября против 1–23 октября','По месяцам · ноябрь по 23-е','Ноябрь по 23-е · 12 месяцев на графике','С декабря 2025 по 23 ноября 2026','Поступления до возвратов','Курс по 1 000 000 сум за визит','1–23 ноября против трёх предыдущих периодов','1 декабря 2025 — 23 ноября 2026','По 23 ноября включительно','Только клиенты с визитами · млн сум','Возврат по месяцу первого приёма','Первые 23 дня каждого месяца','По закупочной стоимости на 23 ноября','Ближайшие сроки на 23 ноября','Ноябрь по 23-е · без дублей','Пунктир — неполный ноябрь · млн сум','Доля визитов по стоимости · ноябрь по 23-е','Ноябрь по 23-е · тыс. сум','Среднее по календарным дням','Первый визит раньше ноября']
function guide(c,n){
 const [q,a,l,role,method]=spec[n]
 const heading=$('.cc-head h4',c);heading.textContent=q
 $('.cc-head p',c).textContent=chips[n]
 const old=$('details.v-footnote',c)
 const info=old||document.createElement('details')
 info.className='v-footnote';info.innerHTML=`<summary>${I('info')}Как считали${I('chevron-down')}</summary><p>${esc(method)}</p>`
 if(!old)c.append(info)
 $('.cc-reserve',c)?.remove()
 if(role==='Исследование')info.querySelector('summary').childNodes[1].textContent='Ограничения выборки'
 let line=$('.v-answer',c)
 if(!line){line=document.createElement('div');line.className='v-answer';$('.cc-head',c).after(line)}
 P12.answer(c,n)
 const trigger=$('[data-focusgraph]',c)
 if(trigger){
 trigger.setAttribute('aria-label','Развернуть · '+q)
 trigger.addEventListener('click',()=>{const d=c.closest('dialog');if(d){$('h3',d).textContent=q;d.setAttribute('aria-label',q)}})
 }
 const numbers=$('[data-readings]',c)
 if(numbers)numbers.addEventListener('click',()=>{const open=c.dataset.view==='table';$('.cc-table',c).scrollTop=0;numbers.title=open?'Вернуться к графику':'Показать точные данные'})
}
P12.answer=(c,n)=>{
 const el=$('.v-answer',c)
 if(!el)return
 el.innerHTML=`<strong>${usd(spec[n][1])}</strong><span>${usd(spec[n][2])}</span>`
}
charts.forEach(guide)
function drill(n,name,body){
 const dialog=modal(name,body)
 return dialog
}
P12.renderChange=host=>{
 const max=Math.max(...g.x.svcCompare.map(s=>Math.abs(s.change)))
 host.innerHTML=`<div class="change-list">${g.x.svcCompare.map((r,i)=>`<button type="button" class="d12-change" data-ch="${i}"><span>${r.name}</span><i><em class="${r.change<0?'loss':''}" style="width:${Math.abs(r.change)*50/max}%"></em></i><b>${r.change>0?'+':''}${fmt(r.change)}</b></button>`).join('')}</div>`
 $$('[data-ch]',host).forEach(b=>b.onclick=()=>{
 const v=g.x.svcCompare[+b.dataset.ch]
 const k=g.services.cur.rows.find(s=>s.id===v.id)
 drill(11,v.name,G11.row('1–23 октября',cash(v.prev))+G11.row('1–23 ноября',cash(v.cur))+G11.row('Вклад в изменение',labelMoney(v.change))+G11.row('Процедур в ноябре',k.visits)+G11.row('После препаратов в ноябре',cash(k.margin)))
 })
}
const c11=charts[11];$('.cc-legend',c11).innerHTML='<span class="key"><i style="background:var(--ink-3)"></i>Снижение</span><span class="key"><i style="background:var(--accent-ink)"></i>Рост · сум</span>'
P12.renderChange($('[data-chart]',c11))
for(let n of [7,8]){
 const c=charts[n]
 $$('.kpi-v,.v-bar-note',c).forEach(el=>el.remove())
 const ledger=$('.ledger',c);if(ledger){const box=document.createElement('details');box.className='p12-receipt';box.innerHTML='<summary>Состав суммы</summary>';ledger.before(box);box.append(ledger)}
}
const line=charts[2],host=$('[data-chart]',line)
const slider=$('input[type=range]',line)
function showLine(){
 const day=+slider.value,cm=host.dataset.metric==='cash',key=cm?'cumCash':'cumRevenue'
 const now=g.cur.days[day-1][key],past=g.prev.days[day-1][key]
 const cmp=host.dataset.compare!=='off'
 const el=$('.v-answer',line)
 const h=cm?'поступления':'выручка'
 $('.cc-head h4',line).textContent=cmp?'Как изменил'+(cm?'ись ':'ась ')+h+'?':(cm?'Сколько получили?':'Сколько начислили?')
 $('.cc-head p',line).textContent=(day===1?'1':'1–'+day)+' ноября'+(cmp?' и октября':'')+' · млн сум'
 el.innerHTML=`<strong>${cmp?labelMoney(now-past):cash(now)}</strong><span>${cmp?esc(day+' ноября · '+moneySummary(now,past)):'Накопленный итог'}</span>`
 const svg=$('svg',host)
 if(!svg)return
 let marker=$('.selected12',svg)
 if(!marker){marker=document.createElementNS('http://www.w3.org/2000/svg','g');marker.classList.add('selected12');svg.append(marker)}
 const path=$('path.ln',svg),prev=$('path.ln-prev',svg)
 if(!path||!prev||!path.getTotalLength())return
 const point=(s)=>{
 const len=s.getTotalLength(),x0=s.getPointAtLength(0).x,end=s.getPointAtLength(len).x,tx=x0+(end-x0)*(day-1)/22
 let left=0,right=len
 for(let j=0;j<14;j++){let mid=(left+right)/2;if(s.getPointAtLength(mid).x<tx)left=mid;else right=mid}
 return s.getPointAtLength((left+right)/2)
 }
 const p=point(path),q=point(prev)
 marker.innerHTML=`<line x1="${p.x}" x2="${p.x}" y1="10" y2="${svg.viewBox.baseVal.height-28}" stroke="var(--ink-3)" stroke-dasharray="2 4"/>${cmp?`<circle cx="${q.x}" cy="${q.y}" r="4" fill="var(--surface)" stroke="var(--ink-3)" stroke-width="2"/>`:''}<circle cx="${p.x}" cy="${p.y}" r="5" fill="var(--s1)" stroke="var(--surface)" stroke-width="2"/>`
}
function moneySummary(n,b){return b?(n===b?'без изменений':Math.abs(100*(n-b)/b).toFixed(1).replace('.',',')+' % '+(n>b?'выше':'ниже')+' октября'):'нет базы для сравнения'}
slider.addEventListener('input',showLine)
line.addEventListener('click',()=>requestAnimationFrame(showLine))
line.addEventListener('gd:seg',()=>requestAnimationFrame(showLine))
new ResizeObserver(()=>requestAnimationFrame(showLine)).observe(host)
host.addEventListener('keydown',e=>{
 if(['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){
 const day=Number(host.getAttribute('aria-valuenow'))
 if(day)slider.value=day
 slider.dispatchEvent(new Event('input'))
 }
})
showLine()
const pay=charts[15],pie=$('.pie-row',pay),details=document.createElement('details')
details.className='p12-receipt';details.innerHTML='<summary>Сравнить три варианта круговой диаграммы</summary>'
pie.before(details);details.append(pie)
const stack=document.createElement('div');stack.className='methods12'
const amounts=['Наличные','Карта','Перевод'].map((label,i)=>[label,g.year.byMethod[label],i+1])
const pct=(x,y)=>String(Math.round(x/y*1000)/10).replace('.',',')+' %'
stack.innerHTML=`<div class="pieces12">${amounts.map(([t,v,i])=>`<i style="flex:${v};background:var(--s${i})"></i>`).join('')}</div><div class="methodlist12">${amounts.map(([t,v,i])=>`<div><i style="background:var(--s${i})"></i><span>${t}</span><b>${cash(v)}</b><span>${pct(v,g.year.cashIn)}</span></div>`).join('')}</div>`
details.before(stack)
$('.cc-legend',pay)?.remove()
details.ontoggle=()=>{if(details.open)$$('[data-chart]',pie).forEach(a=>{GDK.chart.render(a);a.classList.add('drawn')})}
const donut=charts[3]
const dHost=$('[data-chart=donut]',donut)
function shares(){
 const items=$$('.donut-leg button',dHost)
 if(!items.length)return
 items.forEach(b=>{const v=Number($('b',b).textContent.replace(/\s/g,''));const t=$('em',b),l=pct(v,g.months.at(-1).revenue);if(t.textContent!==l)t.textContent=l})
 if(!$('.donut-leg button.on',donut))P12.answer(donut,3)
}
new MutationObserver(shares).observe(dHost,{subtree:true,attributes:true,attributeFilter:['class']})
shares()
const h=charts[4]
for(const cell of $$('.heat-c',h))cell.addEventListener('click',()=>{
 if(cell.getAttribute('aria-pressed')!=='true')return P12.answer(h,4)
 let r=P12.tables[4].body[$$('.heat-c',h).indexOf(cell)]
 $('.v-answer',h).innerHTML=`<strong>${r[0]} · ${r[1]}</strong><span>Визитов за период — ${r[2]}</span>`
})
for(const n of [23,24]){
 const c=charts[n]
 const stock=g.stock.slice().sort((a,b)=>b.leftAmount-a.leftAmount)
 const lots=g.batches.filter(x=>x.left).sort((a,b)=>a.expires.localeCompare(b.expires))
 const total=stock.reduce((s,k)=>s+k.leftAmount,0)
 const units=stock.map(k=>1000*k.leftAmount/total),shares=units.map(Math.floor)
 const rem=1000-shares.reduce((a,b)=>a+b),ranks=units.map((n,i)=>[i,n-shares[i]]).sort((a,b)=>b[1]-a[1])
 for(let t=0;t<rem;t++)shares[ranks[t][0]]++
 $('.cc-legend',c)?.remove();$('.ex-axis-row',c)?.remove()
 $$('.sk-list li',c).forEach((li,i)=>{
 const name=$('.sk-name b',li)?.textContent
 const s=stock.find(r=>r.name===name),batch=lots.find(r=>r.prep===name)
 if(!s||!batch)return
 const days=(Date.parse(batch.expires)-Date.parse(g.brief12.to))/864e5
 const ratio=s.leftAmount/total*100
 li.innerHTML=`<span class="sk-name"><b>${name}</b><small>${n===23?'Остаток · '+s.leftQty+' шт.':'Партия '+batch.label+' · '+batch.left+' шт.'}</small></span><span class="d12-volume">${n===23?`<i style="width:${ratio}%"></i>`:''}</span><span class="sk-val"><b>${n===23?fmt(s.leftAmount):batch.expires.split('-').reverse().join('.')}</b><small>${n===23?(shares[stock.indexOf(s)]/10).toFixed(1).replace('.',',')+' %':'Дней до срока · '+days}</small></span>`
 })
}
const cohorts=$('.coh',charts[21])
cohorts.innerHTML=`<thead><tr><th>Старт</th>${['Визит','+1 мес.','+2 мес.','+3 мес.','+4 мес.','+5 мес.'].map(l=>'<th>'+l+'</th>').join('')}</tr></thead><tbody>${g.x.cohorts.map(r=>`<tr><td class="lbl">${r.label}</td>${Array.from({length:6},(_,i)=>i>=r.cells.length?'<td class="missing12">—</td>':`<td class="r12 ${i===0?'ref12':''} ${g.x.counts.findIndex(m=>m.key===r.key)+i===11?'incomplete12':''}" style="--pct:${r.cells[i]}%" title="${r.cells[i]} %">${r.counts[i]}/${r.size}</td>`).join('')}</tr>`).join('')}</tbody>`
cohorts.insertAdjacentHTML('afterend','<p class="p12-note">Посетили / начали · пунктиром отмечен неполный ноябрь.</p>')
for(const [n,s] of spec.entries()){
 const c=charts[n],p=$('.cc-plot',c);if(!p)continue
 if([0,10,12,13].includes(n)){
 const axis=()=>{const ticks=$$('svg text.ax-x',p),last=ticks.at(-1)
 if(last&&/ноя/i.test(last.textContent))last.textContent='Ноя*'}
 new ResizeObserver(()=>requestAnimationFrame(axis)).observe(p);axis()
 $('.cc-head p',c).textContent=chips[n].replace('последний месяц по 23-е','ноябрь по 23-е')+(n===0||n===13?' · *по 23-е':'')
 }
 if(n===20){
 const table=P12.tables[n]
 const adv=table.body.filter(r=>r[3]>0).length,neg=table.body.filter(r=>r[3]<0).length
 let labels=$$('.cc-legend .key',c)
 if(labels.length===3)labels.forEach((el,i)=>{const text=el.lastChild;if(text.nodeType===3)text.nodeValue=['Расчёт закрыт · '+(table.body.length-adv-neg),'Аванс · '+adv,'Долг · '+neg][i]})
 }
 if(n===29)$$('svg .a-bar',p).forEach((b,i)=>{if([12,18].includes(i))b.style.fill='var(--accent-ink)'})
}
const section=$('#chart-rules')
section.querySelector('.sec-head').insertAdjacentHTML('afterend',`<div class="how12"><div class="btnset12" role="group" aria-label="Назначение диаграммы">${['Все','Основное','Сверка','Исследование'].map((k,i)=>`<button data-purpose="${k}" aria-pressed="${!i}">${k} · ${i?spec.filter(r=>r[3]===k).length:spec.length}</button>`).join('')}</div>
 <div id="guide12">${spec.map(([q,a,desc,type],i)=>`<button data-jump12="${i}" data-usage="${type}"><span>${q}</span><strong>${a}</strong><em>${type}</em>${I('chevron-right')}</button>`).join('')}</div></div>`)
$$('[data-purpose]').forEach(b=>b.onclick=()=>{
 for(const el of $$('[data-purpose]'))el.setAttribute('aria-pressed',el===b)
 for(const el of $$('[data-usage]'))el.hidden=b.dataset.purpose!=='Все'&&el.dataset.usage!==b.dataset.purpose
})
function goto(n){
 const c=charts[n],panel=c?.closest('[data-panel]')
 if(!c)return
 if(panel?.hidden)$('[data-v="'+panel.dataset.panel+'"][role=tab]',panel.closest('[data-tabs]'))?.click()
 requestAnimationFrame(()=>{c.scrollIntoView({block:'start'});$('[data-readings]',c)?.focus({preventScroll:true})})
}
$$('[data-jump12]').forEach(b=>b.onclick=()=>goto(+b.dataset.jump12))
const reads=location.hash.match(/^#v-plot-(\d+)$/);if(reads)window.addEventListener('load',()=>requestAnimationFrame(()=>goto(+reads[1])))
for(let [i,c] of charts.entries()){
 const sec=c.closest('.sec')
 const nav=$('.v-chart-index select',sec)
 if(nav){
 const choices=$$('figure.cc',sec)
 let opt=nav.options[choices.indexOf(c)]
 if(opt)opt.textContent=spec[i][0]
 }
}
for(let el of $$('main>.sec:not([id^=night-])>.sec-head .lead')){
 if(el.textContent.length<154)continue
 const details=document.createElement('details');details.className='reason12';details.innerHTML='<summary>Как пользоваться</summary>';el.before(details);details.append(el)
}
for(const s of $$('.stage-bar')){
 for(const e of $$('.stage-label',s)){
 const next=e.nextElementSibling
 if(next?.classList.contains('seg')&&!next.contains(e)){
 const grp=document.createElement('div');grp.className='toolbar12';e.before(grp);grp.append(e,next)
 }
 }
}
const frame=$('#preview12')
function load(){
 if($('iframe',frame))return
 const el=document.createElement('iframe')
 el.title='Кабинет 19 ноября'
 el.setAttribute('sandbox','allow-scripts')
 el.srcdoc=new TextDecoder().decode(Uint8Array.from(atob($('#app-source').textContent),s=>s.charCodeAt(0)))
 const theme=()=>el.contentWindow?.postMessage({theme12:document.documentElement.dataset.theme},'*')
 el.onload=theme
 frame.append(el);document.addEventListener('gd:theme',theme)
 $('[data-load12]').textContent='Свернуть кабинет'
}
$('[data-load12]').onclick=()=>{if(!$('iframe',frame))load();else{frame.hidden=!frame.hidden;$('[data-load12]').textContent=frame.hidden?'Показать кабинет':'Свернуть кабинет'}}
if(location.hash==='#practice'||window!==window.parent&&document.body.classList.contains('in-comparison12'))load()
})()
