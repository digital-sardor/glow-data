(()=>{
const {$,$$,fmt}=GDK,{I,cash,esc,row,modal,click,appear}=G11
const M=GD.months,now=M.at(-1),year=GD.year,A=GD.v8.an,x=GD.x,matched=GD.matched
const plus=n=>(n>0?'+':'')+fmt(n)
const pct=(a,b)=>b?String(Math.round(a/b*1000)/10).replace('.',',')+' %':'—'
const month=m=>m.full+' '+m.year+(m.key==='2026-11'?' · по 23-е':'')
const date=t=>new Date(t+'T12:00:00').toLocaleDateString('ru',{day:'numeric',month:'short',year:'numeric'})
const rows=(heads,body)=>({heads:heads.split('|'),body})
const cols=['Наличные','Карта','Перевод']
const base=GD.services.cur.rows
const sv=base.slice().sort((a,b)=>b.revenue-a.revenue)
const top=GD.clients.slice().sort((a,b)=>b.revenue-a.revenue)
const batches=GD.batches.filter(b=>b.left).sort((a,b)=>a.expires.localeCompare(b.expires))
const sum=(items,key)=>items.reduce((s,k)=>s+k[key],0)
const heat=GD.heat.days.flatMap((d,i)=>GD.heat.slots.map((t,j)=>[d,t,GD.heat.cells[i][j]]))
const peak=heat.slice().sort((a,b)=>b[2]-a[2])[0]
const bullet=[['Выручка','revenue'],['Касса','cash'],['После затрат','margin'],['Визиты','visits']].map(([name,k])=>[name,now[k],Math.round(sum(matched.slice(-4,-1),k)/3)])
const bal=[['Аванс','01.09',4e6],['Партия A','10.09',-1e6],['Партия A','08.10',-1e6],['Партия B','19.11',-1e6]]
const timeRows=GD.cur.days.slice(0,23).map((r,i)=>[r.d,r.cumRevenue,GD.prev.days[i].cumRevenue,r.cumCash,GD.prev.days[i].cumCash])
const payRows=cols.map(k=>[k,year.byMethod[k],pct(year.byMethod[k],year.cashIn)])
const maxday=x.days.reduce((a,b)=>a.visits>=b.visits?a:b)
const best=A.months.reduce((a,b)=>a.revenue>b.revenue?a:b)
const current=A.months.at(-1),tiers=A.tiers.at(-1)
const maxDom=A.dom.reduce((a,b)=>a.avg>b.avg?a:b)
const fall=[['Касса',now.cash],['Из аванса',-now.dAdvances],['В долг',now.dDebts],['Выручка',now.revenue],['Препараты',-now.cogs],['После затрат',now.margin]]
// Каждый вид получает точную расшифровку, включая нулевые значения.
const defs=[
 ['Поступило за период',cash(year.cashIn),'Возвраты '+cash(year.refunds)+' показаны ниже нуля.',rows('Месяц|Наличные|Карта|Перевод|Возвраты|Касса',M.map(m=>[month(m),...cols.map(c=>m.byMethod[c]||0),-m.refunds,m.cash]))],
 ['После затрат',cash(now.margin),'Выручка за вычетом стоимости препаратов.',rows('Шаг|Сумма, сум',fall)],
 ['Выручка · 1–23 ноября',cash(now.revenue),plus(now.revenue-GD.prev.days[22].cumRevenue)+' сум к тем же дням октября.',rows('Число|Ноябрь · выручка|Октябрь · выручка|Ноябрь · касса|Октябрь · касса',timeRows)],
 ['Ведущая услуга',pct(sv[0].revenue,now.revenue),sv[0].name+' · '+cash(sv[0].revenue),rows('Услуга|Визиты|Сумма, сум|Доля',sv.map(s=>[s.name,s.visits,s.revenue,pct(s.revenue,now.revenue)]))],
 ['Самый занятый интервал',peak[0]+' · '+peak[1],peak[2]+' визитов за период',rows('День|Начало|Визиты',heat)],
 ['Курс Дилнозы','3 из 4','Перенос не стал отдельным визитом.',rows('Шаг|Дата|Состояние',[[1,'10 сентября','Выполнен'],[2,'8 октября','Выполнен'],[3,'19 ноября','Выполнен'],[4,'10–17 декабря','Окно']])],
 ['В партии B','4 из 5','В партии A остатка нет.',rows('Партия|Дата|Клиент|Остаток, шт.',GD.batches.filter(b=>b.prepId==='p-ha').flatMap(b=>b.timeline.map(t=>[b.label,date(t.date),t.client||'Приход',t.left])))],
 ['Остаток аванса',cash(1e6),'После третьей процедуры.',rows('Событие|Дата|Изменение, сум',bal)],
 ['Осталось к оплате',cash(3e5),'Из начисленных 800 000 сум получено 500 000.',rows('Основание|Сумма, сум',[['Услуга',800000],['Получено',500000],['Остаток',300000]])],
 ['Самая высокая выручка',cash(top[0].revenue),top[0].name,rows('Клиент|Визиты|Выручка, сум',top.map(c=>[c.name,c.visits,c.revenue]))],
 ['Ноябрь · разница',cash(now.revenue-now.cash),'Выручка выше кассы за первые 23 дня.',rows('Период|Выручка|Касса|Разница',M.slice(-6).map(m=>[month(m),m.revenue,m.cash,m.revenue-m.cash]))],
 ['Выручка по услугам','1–23 ноября','Одинаковое число дней в обоих месяцах.',rows('Услуга|Ноябрь|Октябрь|Разница',x.svcCompare.map(s=>[s.name,s.cur,s.prev,s.cur-s.prev]))],
 ['Все услуги за период',cash(year.revenue),'Управляйте составом через легенду. Общая сумма включает все ряды.',rows('Месяц|'+x.svcNames.join('|')+'|Итого',x.svcMonths.map((s,i)=>[month(M[i]),...s.parts,s.total]))],
 ['Все визиты',fmt(year.visits),year.clients+' клиента с визитами. Повторные посещения считаются отдельно.',rows('Период|Визиты|Клиенты|Новые',x.counts.map((s,i)=>[month(M[i]),s.visits,s.clients,s.newClients]))],
 ['Касса за период',cash(year.cash),'Поступления за вычетом возвратов.',rows('Операция|Сумма, сум',[...payRows.map(r=>r.slice(0,2)),['Возвраты',-year.refunds],['Касса',year.cash]])],
 ['Доля наличных',payRows[0][2],'База — поступления до возвратов.',rows('Способ оплаты|Поступило, сум|Доля',payRows)],
 ['Осталась одна процедура','3 из 4','Независимые шкалы для курса, препарата и денег.',rows('Объект|Всего|Осталось',[['Курс, процедуры',4,1],['Партия B, шт.',5,4],['Аванс, сум',4000000,1000000]])],
 ['К среднему за три месяца',plus(now.revenue-bullet[0][2])+' сум','Выручка за 1–23 ноября. Сравниваем с теми же днями августа, сентября и октября.',rows('Метрика|1–23 ноября|Среднее|Разница',bullet.map(([s,v,b])=>[s,v,b,v-b]))],
 ['Вернулись ещё раз',pct(x.funnel[1].clients,x.funnel[0].clients),'Доля от всех, кто приходил хотя бы раз.',rows('От визитов|Клиенты|Доля от первой группы',x.funnel.map(f=>[f.n,f.clients,pct(f.clients,x.funnel[0].clients)]))],
 ['Максимум за день',maxday.visits+' визитов',date(maxday.date)+' · один из пиков периода.',rows('День|Визиты|Выручка|Касса',x.days.map(d=>[date(d.date),d.visits,d.revenue,d.cash]))],
 ['Клиенты с визитами',year.clients+' из '+GD.clients.length,'Выберите точку. Стрелки проходят клиентов по числу визитов.',rows('Клиент|Визиты|Выручка|Баланс',GD.clients.map(c=>[c.name,c.visits,c.revenue,c.balance]))],
 ['Когорты',x.cohorts.length+' групп','Прочерк означает, что месяц ещё не наступил. Ноль — визитов не было.',rows('Месяц|Размер|Старт|+1|+2|+3|+4|+5',x.cohorts.map(r=>[r.label,r.size,...Array.from({length:6},(_,i)=>r.cells[i]==null?'—':r.cells[i]+' %')]))],
 ['Касса за 1–23 ноября',cash(now.cash),'Миниатюры сопоставляют первые 23 дня каждого месяца.',rows('Месяц|Выручка|Касса|Визиты',matched.map((r,i)=>[M[i].label,r.revenue,r.cash,r.visits]))],
 ['Стоимость остатка',cash(sum(GD.stock,'leftAmount')),'Закупки и списания посчитаны по партиям.',rows('Препарат|Приход|Списано|Остаток, сум|Количество',GD.stock.map(b=>[b.name,b.bought,b.written,b.leftAmount,b.leftQty]))],
 ['Ближайший срок',date(batches[0].expires),batches[0].prep+' · партия '+batches[0].label,rows('Препарат|Партия|Срок|Остаток',batches.map(b=>[b.prep,b.label,date(b.expires),b.left]))],
 ['Клиентов в ноябре',fmt(current.clients),'Уникальные клиенты по 23 ноября.',rows('Месяц|Клиенты|Новые|Вернулись',A.months.map(m=>[month(m),m.clients,m.fresh,m.back]))],
 ['Лучший месяц',cash(best.revenue),best.full+' '+best.year+' · последний месяц неполный.',rows('Месяц|Выручка, сум',A.months.map(m=>[month(m),m.revenue]))],
 ['Визитов до '+fmt(A.t1)+' сум',tiers.cheap+' %','Ноябрь по 23-е. Сумма округлённых долей может отличаться от 100 %.',rows('Месяц|Нижняя, %|Средняя, %|Верхняя, %',A.tiers.map((s,i)=>[month(M[i]),s.cheap,s.mid,s.high]))],
 ['Средний чек в ноябре',cash(current.avg),'До 23 ноября включительно.',rows('Месяц|Средний чек, сум|Визиты',A.months.map(m=>[month(m),m.avg,m.visits]))],
 ['Самая высокая средняя загрузка',maxDom.day+'-е число','Считаем каждый день только за месяцы, в которых он встречается.',rows('Число|Всего визитов|Наблюдения|В среднем',A.dom.map(r=>[r.day,r.n,r.occ,r.avg.toFixed(2).replace('.',',')]))],
 ['Вернулись в ноябре',current.back+' из '+current.clients,'Впервые пришли '+current.fresh+' человека.',rows('Месяц|Новые|Вернулись|Всего',A.months.map(m=>[month(m),m.fresh,m.back,m.clients]))]
]
const charts=$$('#charts figure.cc,#charts-compare figure.cc,#charts-progress figure.cc,#charts-time figure.cc,#charts-stock figure.cc,#analytics-area figure.cc')
const totals=defs.map(x=>x[3].body.length)
function table(data){
 return `<div class="v-gridscroll" tabindex="0" role="region" aria-label="Точные значения"><table><thead><tr>${data.heads.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')}</tr></thead><tbody>${data.body.map(r=>'<tr>'+r.map((v,j)=>`<td>${typeof v==='number'?fmt(v):esc(v)}</td>`).join('')+'</tr>').join('')}</tbody></table></div>`
}
G11.table=table
const updates={
 4:'Декабрь 2025 — 23 ноября 2026',0:'С декабря 2025 по 23 ноября 2026 · млн сум',
 1:'1–23 ноября · млн сум',3:'1–23 ноября · в сумах',5:'После приёма 19 ноября · следующий визит без точной даты',
 10:'Июнь — ноябрь · последний месяц по 23-е · млн сум',11:'Пять услуг в выборке · млн сум',
 12:'Декабрь — 23 ноября · четыре услуги и остальное',13:'Декабрь — 23 ноября · человек и визитов',
 15:'Наличные, карта и перевод · без возвратов',17:'Ориентир — среднее за первые 23 дня трёх месяцев',19:'Декабрь 2025 — 23 ноября 2026',22:'Первые 23 дня месяца · декабрь — ноябрь'
}
function answer(c,n){
 const [l,v,h]=defs[n]
 let total=$('.v-answer',c)
 if(!total)return
 const mode=n===2&&$('[data-chart=line]',c).dataset.metric==='cash',sum=mode?now.cash:now.revenue
 const value=mode?cash(now.cash):v
 total.innerHTML=`<span class="v-answer-l">${mode?'Касса · 1–23 ноября':esc(l)}</span><strong>${esc(value)}</strong><span>${esc(mode?plus(sum-GD.prev.days[22].cumCash)+' сум к тем же дням октября.':h)}</span>`
}
charts.forEach((card,n)=>{
 const title=$('h4',card).textContent
 card.id='v-plot-'+n
 card.dataset.graph=n
 const head=$('.cc-head',card)
 if(updates[n])$('p',head).textContent=updates[n]
 if(n===2)$('h4',card).textContent='Накопленный итог'
 const native=$('[data-role=view]',card)
 if(native)native.remove()
 const tools=$('.cc-tools',card)||head.appendChild(document.createElement('div'))
 tools.classList.add('cc-tools')
 const area=document.createElement('div');area.className='v-plot-buttons'
 area.innerHTML=`<button type="button" data-readings aria-pressed="false" aria-label="Точные значения · ${esc(title)}">${I('table')}<span>Числа</span></button><button type="button" data-focusgraph aria-label="Развернуть · ${esc(title)}">${I('expand')}</button>`
 head.firstElementChild.append(area)
 const plot=$('.cc-plot',card),data=$('.cc-data',card)
 $('.cc-table',card)?.remove()
 if(data)data.insertAdjacentHTML('beforeend','<div class="cc-table">'+table(defs[n][3])+'</div>')
 const tableBtn=$('[data-readings]',area)
 tableBtn.onclick=()=>{
 const show=card.dataset.view!=='table';card.dataset.view=show?'table':'chart'
 tableBtn.setAttribute('aria-pressed',show);$('span',tableBtn).textContent=show?'График':'Числа'
 tableBtn.setAttribute('aria-label',(show?'Вернуться к графику':'Точные значения')+' · '+title)
 tools.hidden=show
 if(!show)GDK.placeAll()
 }
 $('[data-focusgraph]',card).onclick=()=>{
 const marker=document.createElement('div');marker.style.height=card.offsetHeight+'px';marker.style.gridColumn=getComputedStyle(card).gridColumn
 const home=card.parentElement;home.insertBefore(marker,card)
 const dialog=modal(title,'',true)
 dialog.classList.add('v-chart-dialog');$('.v-modal-body',dialog).append(card)
 // Элементы с собственной анимацией и состоянием сохраняются при переносе.
 if(card.dataset.state!=='data')card.dataset.state='data'
 GDK.placeAll()
 dialog.addEventListener('close',()=>{marker.replaceWith(card);GDK.placeAll();$('[data-focusgraph]',card).focus({preventScroll:true})},{once:true})
 }
 if(![5,7,8,16].includes(n)){head.insertAdjacentHTML('afterend','<div class="v-answer"></div>');answer(card,n)}
 if(n===2){const button=card.querySelector('[data-compare]');button?.addEventListener('click',()=>requestAnimationFrame(()=>{const on=button.getAttribute('aria-pressed')==='true';const key=card.querySelector('.cc-legend .dash');if(key)key.hidden=!on;const elem=card.querySelector('.v-answer span:last-child');if(elem)elem.hidden=!on}))}
 if(n===2)card.addEventListener('gd:seg',e=>{if(e.target.dataset.role==='metric')queueMicrotask(()=>answer(card,n))})
 if([5,7,8,16].includes(n))card.classList.add('v-compact')
 if(n===11){
 const foot=$('.cc-foot span',card);if(foot)foot.textContent='Длинные названия остаются слева. Изменение считается по двум одинаковым периодам, с 1-го по 23-е.'
 }
 if(n===17){let foot=$('.cc-foot span',card);if(foot)foot.textContent='Полоса показывает факт. Вертикальная риска — среднее за первые 23 дня предыдущих трёх месяцев. Для каждого показателя своя шкала.'}
 if(n===4){
 const heat=$('.heat',card),output=$('.v-answer',card)
 const cells=$$('.heat-c',heat)
 cells.forEach((el,i)=>{
 const n=+el.textContent||0
 const tone=n===0?'var(--surface-2)':'var(--seq-'+Math.min(6,Math.ceil(n*6/peak[2]))+')'
 el.style.setProperty('--c',tone);el.style.setProperty('--hc',n===0?'var(--ink-3)':'var(--heat-'+Math.min(6,Math.ceil(n*6/peak[2]))+')')
 el.setAttribute('aria-pressed','false')
 el.onclick=()=>{
 let off=el.getAttribute('aria-pressed')==='true'
 cells.forEach(b=>b.setAttribute('aria-pressed','false'))
 if(off){answer(card,4);return}
 el.setAttribute('aria-pressed','true');const r=defs[4][3].body[i]
 output.innerHTML=`<span>Выбранный интервал</span><strong>${r[0]} · ${r[1]}</strong><span>Визитов за период — ${r[2]}. Повторное нажатие сбрасывает выбор.</span>`
 }
 el.onkeydown=e=>{let delta={ArrowRight:1,ArrowLeft:-1,ArrowDown:10,ArrowUp:-10}[e.key];if(delta){e.preventDefault();cells[i+delta]?.focus()}}
 })
 }
 if([7,8].includes(n)){
 const v=$('.kpi-v',card)
 if(v)v.insertAdjacentHTML('beforebegin',`<div class="v-bar-note"><span>${n===7?'Осталось от аванса':'Оплачено'}</span><b>${n===7?'25 %':'62,5 %'}</b></div>`)
 }
 if(n===9)$$('.rank-bar',card).forEach((b,i)=>{b.previousElementSibling?.insertAdjacentHTML('afterbegin',`<span class="v-rank">${i+1}</span>`)})
 if(n===23||n===24){
 $('.sk-list',card).setAttribute('role','group');$('.sk-list',card).setAttribute('aria-label',title)
 $$('.sk-list li',card).forEach((li,i)=>{li.tabIndex=0;li.setAttribute('role','button')
 li.onclick=()=>{const name=$('.sk-name b',li)?.textContent
 const list=GD.batches.filter(x=>x.prep===name).sort((a,b)=>b.received.localeCompare(a.received))
 modal(name||'Партии препарата',table(rows('Партия|Приход|До|Осталось|Сумма, сум',(list.length?list:batches).map(r=>[r.label,date(r.received),date(r.expires),r.left,r.leftAmount]))),true)
 }
 li.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();li.click()}}
 })
 }
 const foot=$$('.cc-foot',card)
 if(foot.length){
 const details=document.createElement('details');details.className='v-footnote'
 details.innerHTML='<summary>'+I('info')+'Как читать'+I('chevron-down')+'</summary>'
 card.append(details);foot.forEach(f=>details.append(f))
 }
})
// Открытие увеличенного графика использует top layer, подсказка должна оставаться внутри него.
document.addEventListener('click',e=>{
 const d=$('.v-chart-dialog[open]'),t=$('#tip')
 if(d&&t&&!d.contains(t)){d.append(t);d.addEventListener('close',()=>document.body.append(t),{once:true})}
})
for(let id of ['charts','charts-compare','charts-progress','charts-time','charts-stock','analytics-area']){
 const sec=$('#'+id);if(!sec)continue
 const cards=$$('figure.cc',sec)
 let nav=document.createElement('div');nav.className='v-chart-index'
 nav.innerHTML='<label>Перейти к графику<select aria-label="Выбрать график">'+cards.map((c,i)=>`<option value="${i}">${$('h4',c).textContent}</option>`).join('')+'</select></label>'+G11.btn('Открыть','select','btn-sm','arrow-down')
 $('.sec-head',sec).after(nav)
 $('button',nav).onclick=()=>{
 const c=cards[+$('select',nav).value]
 if(c.offsetWidth===0&&id==='analytics-area'){
 const parent=c.closest('[data-panel]');if(parent)$('[role=tab][data-v='+parent.dataset.panel+']',sec)?.click()
 }
 c.scrollIntoView({block:'start'});$('[data-readings]',c).focus({preventScroll:true})
 }
}
G11.charts=charts
})()
;(()=>{
const {charts,table,I,cash,esc}=G11,{$,$$,fmt}=GDK
const m=GD.months.at(-1)
const steps=[['Касса',m.cash,true],['Из авансов',-m.dAdvances],['В долг',m.dDebts],['Выручка',m.revenue,true],['Препараты',-m.cogs],['После затрат',m.margin,true]]
const years=GD.year,ys=[...['Наличные','Карта','Перевод'].map(k=>[k,years.byMethod[k]]),['Возвраты',-years.refunds],['Касса',years.cash,true]]
for(const [idx,series,max] of [[1,steps,m.revenue],[14,ys,years.cashIn]]){
 const card=charts[idx];if(!card)continue
 let val=0
 const narrow=document.createElement('div');narrow.className='v-water'
 narrow.innerHTML=series.map(([k,n,total])=>{
 const a=total?0:val;val=a+n
 return `<div><span>${k}<b>${!total&&n>0?'+':''}${cash(n)}</b></span><div class="v-rail"><i style="--start:${Math.min(a,val)*100/max}%;--length:${Math.abs(n)*100/max}%;--fill:var(--s${total?1:n<0?4:6})"></i></div></div>`
 }).join('')
 $('.cc-plot',card).append(narrow)
}
if(charts[5])$$('.plan-axis .plan-track span',charts[5]).forEach(s=>s.textContent=s.textContent.slice(0,3))
if(charts[6])$$('.units',charts[6]).forEach((list,j)=>{
 const cells=$$('.unit-c',list)
 const out=document.createElement('div');out.className='v-units-info';out.setAttribute('role','status')
 list.after(out)
 cells.forEach((cell,i)=>{
 const text=$('b',cell).textContent,details=$('small',cell)?.textContent
 cell.setAttribute('aria-label','Шприц '+(i+1)+' · '+text+' '+(details||''));cell.setAttribute('role','button')
 cell.insertAdjacentHTML('afterbegin','<span class="v-no">'+(i+1)+'</span>')
 const show=()=>{
 cells.forEach(x=>x.setAttribute('aria-pressed',x===cell))
 out.textContent=(j?'B':'A')+' · '+(i+1)+' из 5 · '+text+(details?' · '+details:'')+' · '+cash(j?5e5:4e5)
 }
 cell.onclick=show;cell.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();show()}}
 if(!i)show()
 })
})
const slots=charts[4]
if(slots){
 const h=$('.heat',slots),select=document.createElement('div')
 select.className='v-heat-buttons v-chiprow'
 select.innerHTML='<button aria-pressed="true">10:00–14:00</button><button aria-pressed="false">15:00–19:00</button>'
 h.before(select)
 let n=0
 const adjust=()=>{
 const small=slots.clientWidth<515
 select.hidden=!small
 const cells=[...h.children]
 let k=-1
 for(const cell of cells){
 if(cell.classList.contains('heat-c')||cell.classList.contains('heat-h')&&cell.textContent.trim()){
 k=(k+1)%10;cell.hidden=small&&Math.floor(k/5)!==n
 }
 }
 h.classList.toggle('v-narrow',small)
 }
 $$('button',select).forEach((b,i)=>b.onclick=()=>{n=i;$$('button',select).forEach((e,j)=>e.setAttribute('aria-pressed',j===i));adjust()})
 new ResizeObserver(adjust).observe(slots);adjust()
}
function ratioIO(){
 for(const el of $$('.heat-c,.coh td.c')){
 const rgb=getComputedStyle(el).backgroundColor.match(/\d+/g)
 if(!rgb||!el.getClientRects().length)continue
 const lum=rgb.slice(0,3).reduce((acc,c,i)=>{let k=c/255;return acc+([.2126,.7152,.0722][i])*(k<=.04045?k/12.92:((k+.055)/1.055)**2.4)},0)
 el.style.setProperty('--hc',lum>.179?'#000':'#fff')
 }
}
ratioIO();document.addEventListener('gd:theme',()=>requestAnimationFrame(ratioIO))
document.addEventListener('click',e=>{if(e.target.closest('[data-hue-pick],.v-heat-buttons,[data-focusgraph]'))requestAnimationFrame(ratioIO)})
const ring=charts[3]
if(ring){
 const metric=$('.v-answer',ring),original=metric.innerHTML
 const update=()=>{const current=$('.donut-leg .on',ring)
 if(current){let name=$('span',current).childNodes[0].textContent,value=$('b',current).textContent
 const pct=(Number(value.replace(/\s/g,''))/m.revenue*100).toFixed(1).replace('.',',')
 metric.innerHTML=`<span>${esc(name)}</span><strong>${value} сум</strong><span>${pct} % всей выручки</span>`
 }else metric.innerHTML=original}
 const monitor=new MutationObserver(update)
 monitor.observe($('[data-chart=donut]',ring),{subtree:true,attributes:true,attributeFilter:['class']})
}
for(let i of [10,12,13]){
 const c=charts[i];if(!c)continue
 const legend=$('.cc-legend',c)
 if(!legend)continue
 let btn=document.createElement('button');btn.type='button';btn.className='v-all-series';btn.textContent='Все ряды';btn.disabled=true
 legend.append(btn)
 const list=$$('[data-series]',legend)
 const toggle=()=>btn.disabled=list.every(x=>x.getAttribute('aria-pressed')==='true')
 legend.addEventListener('click',()=>requestAnimationFrame(toggle));legend.addEventListener('dblclick',()=>requestAnimationFrame(toggle))
 btn.onclick=()=>list.filter(x=>x.getAttribute('aria-pressed')==='false').forEach(x=>x.click())
}
const day=charts[2]
if(day){
 const host=$('[data-chart=line]',day)
 const meter=document.createElement('div');meter.className='v-meter'
 meter.innerHTML='<span></span><input type="range" aria-label="Число месяца для сравнения" min="1" max="23" value="23"><div></div>'
 host.after(meter)
 function render(){
 let i=+$('input',meter).value-1,k=host.dataset.metric==='cash'?'cumCash':'cumRevenue'
 let today=GD.cur.days[i][k],prev=GD.prev.days[i][k]
 $('span',meter).textContent=(i+1)+' ноября'
 $('div',meter).innerHTML=`<span>${fmt(today)} сум</span>${host.dataset.compare==='off'?'':'<span>Октябрь · '+cash(prev)+'</span>'}`
 $('input',meter).setAttribute('aria-valuetext',(i+1)+' ноября · '+cash(today))
 }
 render();$('input',meter).oninput=render;day.addEventListener('click',()=>requestAnimationFrame(render))
}
})()
