'use strict'
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)]
const {now,services,preps,imgs}=DATA
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const I=(id,n=19)=>`<svg width="${n}" height="${n}" viewBox="0 0 256 256" fill="currentColor" aria-hidden="true"><use href="#gd-${id}"/></svg>`
const num=x=>(x<0?'−':'')+Math.abs(Math.round(x)).toLocaleString('ru-RU').replace(/\s/g,' ')
const money=x=>num(x)+' сум'
const sign=x=>(x>0?'+':'')+num(x)
const pretty=x=>Number(x.toFixed(1)).toLocaleString('ru-RU')
const sum=(list,k)=>list.reduce((n,x)=>n+(typeof k==='function'?k(x):x[k]),0)
const dateObj=t=>new Date(t+'T12:00:00Z')
const date=(t,month='long',year=false)=>dateObj(t).toLocaleDateString('ru-RU',{month,day:'numeric',year:year?'numeric':undefined,timeZone:'UTC'})
const shift=(iso,d)=>new Date(+dateObj(iso)+864e5*d).toISOString().slice(0,10)
const weekStart=t=>shift(t,-((dateObj(t).getUTCDay()+6)%7))
const dayname=(s,short=false)=>dateObj(s).toLocaleDateString('ru-RU',{weekday:short?'short':'long',timeZone:'UTC'})
const cap=s=>s[0].toUpperCase()+s.slice(1)
const fmtTime=t=>{let [h,m]=t.split(':');return +h*60 + +m}
const endTime=n=>[Math.floor(n/60)%24,n%60].map(x=>String(x).padStart(2,'0')).join(':')
const range=(a,b)=>a===b?date(b):a.slice(0,7)===b.slice(0,7)?(+a.slice(-2))+'–'+date(b):date(a,'short')+' – '+date(b,'short')
const ratio=(a,b)=>b?pretty(100*a/b)+' %':'—'
const btn=(cmd,s,cl='',icon='',extra='')=>`<button type="button" class="btn ${cl}" data-do="${cmd}" ${extra}>${icon?I(icon,18):''}${s}</button>`
const ib=(cmd,ic,label,cl='',extra='')=>`<button type="button" class="ib ${cl}" data-do="${cmd}" aria-label="${esc(label)}" title="${esc(label)}" ${extra}>${I(ic,20)}</button>`
const note=(icon,text,cl='')=>`<div class="note ${cl}">${I(icon,18)}<div>${text}</div></div>`
const pill=(s,cl='',ic='')=>`<span class="pill ${cl}">${ic?I(ic,14):''}${s}</span>`
const row=(k,v,cl='')=>`<div class="row ${cl}"><span>${k}</span><strong>${v}</strong></div>`
const split=(k,v,cl='')=>`<div class="split ${cl}">${k}${v}</div>`
const seg=(name,choices,active,label)=>`<div class="seg" role="group" aria-label="${label}">${choices.map(([k,s])=>btn(name+':'+k,s,'','','aria-pressed="'+(k===active)+'"')).join('')}</div>`
const title=(t,extra='',side='')=>`<div class="heading"><div><h1>${t}</h1>${extra?'<p>'+extra+'</p>':''}</div>${side}</div>`
const empty=(icon,heading,desc,action='')=>`<div class="empty">${I(icon,30)}<b>${heading}</b><p>${desc}</p>${action}</div>`
const links=[['day','Сегодня'],['clients','Клиенты'],['stock','Препараты'],['money','Финансы'],['reports','Аналитика']]
const names=Object.fromEntries(links.concat([['client','Карта клиента'],['visit','Приём'],['close','Завершение'],['tasks','Договорённости'],['services','Услуги'],['profile','Настройки']]))
const searchParams=new URLSearchParams(location.search),embedded=window!==window.parent
const sessionKey='glow-study-12'
function fresh(){return {people:DATA.people,schedule:DATA.schedule,payments:DATA.payments,tasks:DATA.tasks,batches:DATA.batches,drafts:{},date:now,selected:'v-0003',color:searchParams.get('theme')==='dark'?'dark':'light',view:'all',clientSort:'name',range:'month',metric:'revenue',table:'all',taskfilter:'due',stockfilter:'all',saved:0}}
let state=structuredClone(fresh()),route='day',arg='',part='',q='',page=0,emptyMessage='',timer,returnFocus,showDone=false,selectedDay=-1
if(!embedded)try{let s=JSON.parse(sessionStorage.getItem(sessionKey));if(s&&s.schedule&&s.drafts)state=s}catch{}
if(searchParams.has('theme'))state.color=searchParams.get('theme')==='dark'?'dark':'light'
function persist(){if(!embedded)try{sessionStorage.setItem(sessionKey,JSON.stringify(state))}catch{}}
const person=id=>state.people.find(p=>p.id===id)
const svc=id=>services.find(s=>s.id===id)
const visit=id=>state.schedule.find(v=>v.id===id)
const prep=id=>preps.find(p=>p.id===id)
const batch=id=>state.batches.find(b=>b.id===id)
const live=()=>state.schedule.filter(v=>v.done)
const ordered=(x,y)=>(x.date+x.time).localeCompare(y.date+y.time)
const historyFor=c=>live().filter(v=>v.c===c).sort((a,b)=>ordered(b,a))
const balance=c=>sum(state.payments.filter(p=>p.c===c),'amount')-sum(historyFor(c),'fee')
const qty=b=>b.qty-sum(live().filter(v=>v.lot===b.id),'qty')
const due=()=>state.tasks.filter(t=>t.from<=now&&t.result!=='сделано').sort((a,b)=>a.to.localeCompare(b.to))
const activeDay=()=>state.schedule.filter(v=>v.date===state.date).sort(ordered)
const cashOn=s=>sum(state.payments.filter(p=>p.date===s),'amount')
const ava=(c,lg=false)=>`<span class="avatar ${lg?'big':''} t${Number(c.slice(-2))%5}" aria-hidden="true">${initials(person(c).name)}</span>`
const initials=s=>esc(s.split(' ').map(n=>n[0]).slice(0,2).join(''))
function balanceTag(c){let b=balance(c);return b===0?pill('Расчёты закрыты','ok','check'):pill((b<0?'Долг ':'Аванс ')+money(Math.abs(b)),b<0?'debt':'accent')}
const clientButton=(p,s='')=>`<button type="button" class="identity" data-do="go:client/${p.id}">${ava(p.id)}<span><strong>${esc(p.name)}</strong>${s?'<small>'+esc(s)+'</small>':''}</span></button>`
const photo=(id,kind,caption='')=>`<button type="button" data-do="photo:${id}:${kind}" class="pic"><img src="${imgs[id+kind]||imgs[id+'ava']}" alt="${kind==='before'?'До':'После'}"><span>${esc(caption||(kind==='before'?'До':'После'))}</span></button>`
const pair=id=>`<div class="photos">${photo(id,'before')+photo(id,'after')}</div>`
function bars(n){
 return `<div class="course" role="img" aria-label="Выполнено ${n} из четырёх процедур">${[1,2,3,4].map(a=>`<span class="${a<=n?'filled':''}">${Array.from({length:14},(_,i)=>`<i style="height:${Math.round(40+60*Math.sin(Math.PI*i/13))}%"></i>`).join('')}</span>`).join('')}</div>`
}
function nav(){
 const active=['visit','close'].includes(route)?'day':route==='client'?'clients':route
 const list=links.map(([id,l])=>`<a href="#${id}" ${id===active?'aria-current="page"':''}>${I(id,21)}<span>${l}</span></a>`).join('')
 $('#sidebar').innerHTML=`<nav aria-label="Кабинет">${list}</nav><div class="extra"><a href="#tasks" ${route==='tasks'?'aria-current="page"':''}>${I('chat',21)}Договорённости<b>${due().length}</b></a><a href="#services" ${route==='services'?'aria-current="page"':''}>${I('list',21)}Услуги</a></div><div class="sidebottom">${btn('help','Горячие клавиши','ghost','info')}<a class="user" href="#profile"><span class="avatar t1">ОР</span><span>Ойдин Рашидова<small>Учебный кабинет</small></span>${I('tools',18)}</a></div>`
 $('#dock').innerHTML=list
 const parent=route==='client'?'clients':['visit','close'].includes(route)?'day':''
 $('#bar').innerHTML=`<div class="crumb">${parent?`<a href="#${parent}">${names[parent]}</a>${I('right',14)}`:''}${parent?'<b>'+names[route]+'</b>':'<b>Кабинет Ойдин</b><small>Учебные данные</small>'}</div><div class="mbrand"><a href="#day">${$('#brand').innerHTML}</a></div>
 <div class="tools"><button class="search" data-do="find" aria-label="Поиск по кабинету">${I('search',18)}<span>Найти в кабинете</span><kbd>⌘ K</kbd></button>
 ${ib('theme',state.color==='dark'?'sun':'moon','Сменить тему')}
 <a class="ib alerts" href="#tasks" aria-label="Договорённости, ${due().length}">${I('bell',20)}${due().length?'<i></i>':''}</a>
 <a href="#profile" class="profile" aria-label="Настройки">ОР</a></div>`
}
function appointments(v,selected){
 let p=person(v.c),s=svc(v.s),isNow=selected&&!v.done
 let tag=v.done?pill('Завершён','ok','done'):isNow?pill(v.date===now&&v.time==='11:30'?'Сейчас':'Выбрано','accent'):v.confirmed?pill('Подтверждён','ok','check'):balance(p.id)<0?pill('Долг','debt'):''
 return `<button class="booking ${selected?'sel':''} ${v.done?'finished':''}" aria-pressed="${selected}" data-do="pick:${v.id}"><span class="time">${v.time}<small>${s.minutes} мин</small></span>${ava(v.c)}<span class="who"><b>${esc(p.name)}</b><small>${s.name}${v.id==='v-0003'?' · 3 из 4':''}</small></span><span class="status">${tag}</span><span class="fee">${num(v.fee)}<small>${v.done?'начислено':balance(v.c)>=v.fee?'из аванса':'по плану'}</small></span>${I('right',16)}</button>`
}
function selectedInfo(v){
 let p=person(v.c),s=svc(v.s),prev=historyFor(v.c).find(z=>z.id!==v.id&&ordered(z,v)<0),credit=balance(v.c)
 const isMain=v.id==='v-0003',pending=v.date>now
 return `<div class="pane selectedInfo"><div class="micro">${v.done?'Итог визита':pending?'Будущий визит':v.id==='v-0003'?'На приёме':'По записи'}<span>${v.time} – ${endTime(fmtTime(v.time)+s.minutes)}</span></div>
 <div class="personhead">${ava(v.c,true)}<div><h2>${esc(p.name)}</h2><span>${s.name}</span></div>${ib('go:client/'+v.c,'out','Карта клиента')}</div>
 ${isMain?`<div class="progressline"><span>Курс процедур</span><b>${v.done?3:2} из 4</b></div>${bars(v.done?3:2)}`:''}
 ${row(credit<0?'Долг клиента':credit>0?'Аванс':'Баланс',money(Math.abs(credit)))}${row(v.done?'Начислено':'Стоимость',money(v.fee))}
 ${prev?row('Прошлый визит',date(prev.date)):''}
 ${p.contraindications?note('alert',esc(p.contraindications),'warn'):''}
 ${btn('go:visit/'+v.id,v.done?'Открыть итог':pending?'Открыть запись':'Открыть приём','primary full','next')}
 </div>`
}
function taskRow(t){
 return `<button class="taskrow" data-do="task:${t.id}"><span class="dotico ${t.to<now?'amber':''}">${I('chat',17)}</span><span class="who"><b>${esc(person(t.clientId).name)}</b><small>${esc(t.text)}</small></span><span class="short ${t.to<now?'over':''}">${t.from>now?range(t.from,t.to):'до '+date(t.to,'short')}</span>${I('right',15)}</button>`
}
function dayPage(){
 const day=state.date,rows=activeDay(),done=rows.filter(v=>v.done),active=rows.find(v=>v.id===state.selected)||rows.find(v=>!v.done)||rows[0]
 state.selected=active?.id||''
 const start=weekStart(day)
 const week=Array.from({length:7},(_,i)=>{let t=shift(start,i),n=state.schedule.filter(v=>v.date===t).length
 return `<button data-do="day:${t}" ${day===t?'aria-current="date"':''} aria-label="${date(t)} · записей ${n}"><span>${dayname(t,true)}</span><b>${+t.slice(-2)}</b><i>${n||'—'}</i></button>`}).join('')
 const dateControl=`<div class="date-control">${ib('move:-7','left','На неделю назад')}${btn('pickdate',date(day),'','calendar')}${ib('move:7','right','На неделю вперёд')}</div>`
 const ts=due()
 const unit=(t,v)=>`<div><span>${t}</span><strong>${v}</strong></div>`
 return title(day===now?'Сегодня':cap(dayname(day)),cap(dayname(day))+', '+date(day)+' 2026',btn('new','Записать','primary','add'))+
 `<div class="daygrid"><div class="pane agenda">
 <div class="paneHead"><h3>Расписание</h3><div class="inline">${day!==now?btn('day:'+now,'Сегодня','flat'):''}${dateControl}</div></div>
 <div class="week">${week}</div>
 <div class="daily">${unit('Завершено',done.length+' <small>из '+rows.length+'</small>')+unit('Выручка, сум',num(sum(done,'fee')))+unit('Касса, сум',num(cashOn(day)))}</div>
 <div class="listhead"><span>Приёмы · сум</span>${done.length&&rows.length>done.length?btn('toggleDone',showDone?'Скрыть завершённые':'Завершённые · '+done.length+' ↓','flat'):''}</div>
 <div class="bookings">${rows.length?rows.filter(v=>showDone||!v.done||done.length===rows.length).map(v=>appointments(v,v===active)).join(''):empty('day','Свободный день','Выберите другую дату или добавьте запись.',btn('new','Записать клиента','','add'))}</div>
 </div><div class="railright">
 ${active?selectedInfo(active):''}
 <div class="pane tasks"><div class="paneHead"><h3>Кому написать <small>${ts.length}</small></h3>${btn('go:tasks','Все','flat')}</div>
 ${ts.slice(0,3).map(taskRow).join('')||'<p class="muted pad">На сегодня всё сделано.</p>'}</div>
 </div></div>`
}
function visitPage(v,closing=false){
 if(!v)return dayPage()
 const p=person(v.c),s=svc(v.s),hist=historyFor(v.c),prev=hist.find(r=>ordered(r,v)<0),credit=balance(v.c)
 const closed=v.done,isMain=v.id==='v-0003',future=v.date>now
 if(closing&&!future&&!closed)return closingPage(v,p,s,credit)
 const charges=state.payments.filter(a=>a.visit===v.id)
 const last=prev?`<div class="pane pad"><div class="paneHead"><h3>Последний приём</h3><span class="muted">${date(prev.date)}</span></div>
 ${row('Процедура',svc(prev.s).name)}${prev.lot?row('Препарат',batch(prev.lot).series+' · партия '+batch(prev.lot).label):''}
 ${prev.photos.length?pair(v.c):'<p class="muted">Снимков этого визита нет.</p>'}</div>`:empty('person','Первый приём','У этой клиентки ещё нет истории процедур.')
 const plan=state.tasks.find(t=>t.clientId===p.id&&t.result!=='сделано')
 const draft=state.drafts[v.id]
 return `<div class="backline">${btn('go:day','Расписание','flat','prev')}${pill(closed?'Приём завершён':future?'Будущая запись':'Приём','accent')}</div>`+
 title(esc(p.name),date(v.date)+' · '+v.time+' · '+s.name,btn('go:client/'+p.id,'Карта клиента','','person'))+
 `<div class="daygrid"><div class="stack">
 ${p.contraindications?note('alert','<b>'+esc(p.contraindications)+'</b> · '+esc(p.notes),'warn'):''}
 ${closed?`<div class="pane pad"><div class="paneHead"><h3>Итог приёма</h3>${I('done',22)}</div>${row('Услуга',s.name)+row('Начислено',money(v.fee))+row('Получено сейчас',money(sum(charges,'amount')))+row('Затраты на препарат',money(v.cost))}
 ${v.lot?row('Партия '+batch(v.lot).label,'Списано '+v.qty+' шт.'):''}${v.note?'<p class="muted space">'+esc(v.note)+'</p>':''}
 ${v.photos.length?`<div class="photos">${v.photos.map(k=>photo(v.c,k==='до'?'before':'after')).join('')}</div>`:''}</div>`:last}
 </div><div class="stack">
 <div class="pane pad"><h3>${closed?'После визита':'Запись'}</h3>
 ${isMain?`<div class="progressline"><span>Пройдено</span><b>${closed?3:2} из 4</b></div>${bars(closed?3:2)}`:''}
 ${row(credit<0?'Долг':closed?'Аванс':'Аванс до визита',money(Math.abs(credit)))}
 ${!closed?row('Стоимость',money(v.fee))+row('К оплате',money(Math.max(0,v.fee-credit))):''}
 ${isMain&&!closed?note('advance','Из аванса спишется '+money(v.fee)+'. Останется '+money(credit-v.fee)+'.'):''}
 ${plan&&closed?btn('task:'+plan.id,'Связаться '+date(plan.from),'soft full','chat'):''}
 ${!closed&&!future?`<div class="visit-actions"><div class="photoaction">${btn('snap:'+v.id,draft?.before?'Фото «до» добавлено':'Добавить фото «до»','full',draft?.before?'check':'camera')}</div>${btn('go:close/'+v.id,'К завершению','primary full','next')}</div>`:''}
 ${future?`<div class="stack smallgap">${btn('confirm:'+v.id,v.confirmed?'Подтверждено':'Подтвердить запись','primary full','check')+btn('reschedule:'+v.id,'Перенести','full','calendar')}</div>`:''}
 ${closed?btn('go:day','К расписанию','primary full','day'):''}
 </div></div></div>`
}
function available(s){return state.batches.filter(b=>b.prepId===s.prep&&qty(b)>0&&b.expires>=now).sort((a,b)=>a.expires.localeCompare(b.expires))}
function draftFor(v){
 if(!state.drafts[v.id]){
 const bs=available(svc(v.s)),lot=bs.find(b=>b.id===v.lot)||bs[0]
 state.drafts[v.id]={lot:lot?.id||'',qty:v.qty||1,received:Math.max(0,v.fee-balance(v.c)),method:'Наличные',follow:v.id==='v-0003'?'3':'none',before:false,after:false}
 }
 return state.drafts[v.id]
}
function closingPage(v,p,s,credit){
 const d=draftFor(v),b=batch(d.lot),avail=available(s),amount=b?qty(b):0
 return `<div class="backline">${btn('go:visit/'+v.id,'К приёму','flat','prev')}${pill('Черновик','accent','file')}</div>`+
 title('Закрытие приёма',esc(p.name)+' · '+v.time)+
 `<div class="daygrid checkout"><div class="pane pad">
 ${split('<h3>'+s.name+'</h3>','<b>'+money(v.fee)+'</b>')}
 ${s.prep?`<div class="sectionrule"><label class="field">Партия препарата<select id="lot">${avail.map(x=>`<option value="${x.id}" ${x.id===d.lot?'selected':''}>${prep(x.prepId).name} · ${x.label} · ${x.series}</option>`).join('')}</select></label>
 ${!b||amount<1?note('alert','Нет доступных единиц. Выберите другую партию.','warn'):
 `<div class="split spend"><span><b>Расход, шт.</b><small>В наличии ${amount} · ${money(b.unitCost)} за шт.</small></span><div class="counter">${ib('qty:-1','minus','Уменьшить','',d.qty<=1?'disabled':'')}<b>${d.qty}</b>${ib('qty:1','add','Увеличить','',d.qty>=amount?'disabled':'')}</div></div>`}
 </div>`:''}
 <div class="sectionrule"><label class="field">Получено сейчас, сум<input type="text" autocomplete="off" inputmode="numeric" id="paid" aria-describedby="paidHint" value="${esc(d.received)}"></label>
 <span id="paidHint"></span>
 ${seg('method',['Наличные','Карта','Перевод'].map(a=>[a,a]),d.method,'Способ оплаты')}</div>
 <div class="sectionrule"><h4>Следующий шаг</h4>${seg('follow',[['2','2 недели'],['3','3–4 недели'],['none','Без напоминания']],d.follow,'Срок следующего шага')}<p class="muted">${d.follow==='none'?'Новой договорённости не будет.':'Написать '+date(shift(now,d.follow==='3'?21:14))+'. Точное время согласуете позже.'}</p></div>
 <div class="sectionrule"><h4>Снимки процедуры</h4><div class="inline">${btn('snap:'+v.id,d.before?'До · добавлено':'Фото до','',d.before?'check':'camera')+btn('after:'+v.id,d.after?'После · добавлено':'Фото после','',d.after?'check':'camera')}</div></div>
 </div><div class="stack"><div class="pane pad receipt"><h3>Расчёт</h3><div id="totals" aria-live="polite"></div><div class="receiptfoot"><span id="stickyAmt"></span>${btn('commit:'+v.id,'Завершить приём','primary full','check')}<div class="tiny dim">Учебный режим · без реального списания</div></div></div></div></div>`
}
function compute(v){
 const d=draftFor(v),raw=String(d.received).replace(/[ \u00a0\u202f]/g,''),amt=Number(raw),b=batch(d.lot),due=balance(v.c),end=due-v.fee+amt
 const valid=/^\d{0,10}$/.test(raw)&&amt<=1e9
 const stockOK=!svc(v.s).prep||b&&b.prepId===svc(v.s).prep&&d.qty>0&&d.qty<=qty(b)
 const cost=b?b.unitCost*d.qty:0
 return{valid,stockOK,cost,amt,due,end,b,d}
}
function updateReceipt(){
 if(!$('#totals'))return
 const v=visit(arg),{valid,stockOK,cost,amt,due,end,b,d}=compute(v)
 $('#stickyAmt').innerHTML='<small>'+(valid&&end<0?'Останется долг':'Аванс после')+'</small><b>'+(valid?money(Math.abs(end)):'—')+'</b>';$('#paid').setAttribute('aria-invalid',String(!valid))
 $('#paidHint').className=valid?'muted':'error'
 $('#paidHint').textContent=!valid?'Укажите целую сумму от нуля до 1 млрд.':amt>Math.max(0,v.fee-due)?'Доплата увеличит аванс.':due>=v.fee?'Процедура покрыта авансом.':'Внесите сумму фактической оплаты.'
 $$('.checkout [data-do^="method:"]').forEach(el=>el.disabled=!amt||!valid)
 $('#totals').innerHTML=row('Стоимость',money(v.fee))+row(due>=0?'Аванс до визита':'Долг до визита',money(Math.abs(due)))+row('Поступление',valid?money(amt):'—')+row(valid&&end<0?'Останется долг':'Останется аванс',valid?money(Math.abs(end)):'—','total')+(b?row('Партия '+b.label,stockOK?'Останется '+(qty(b)-d.qty)+' из '+b.qty:'Недостаточно'):'' )+row('Себестоимость',money(cost))+row('После препаратов',money(v.fee-cost))
 $('[data-do^="commit:"]').disabled=!valid||!stockOK
}
function clientList(){
 let a=state.people.filter(p=>p.createdOn<=now||state.schedule.some(v=>v.c===p.id))
 const f=state.view,choices=[['all','Все'],['advance','Аванс'],['debt','Долг'],['plan','Записаны']]
 const pred=(p,k)=>k==='advance'?balance(p.id)>0:k==='debt'?balance(p.id)<0:k==='plan'?state.schedule.some(v=>!v.done&&v.c===p.id):true
 let list=a.filter(p=>pred(p,f)&&matches(p,q))
 const info=list.map(p=>{let last=historyFor(p.id);return {p,last,amt:balance(p.id)}})
 info.sort((a,b)=>state.clientSort==='visit'?(b.last[0]?.date||'').localeCompare(a.last[0]?.date||''):state.clientSort==='balance'?b.amt-a.amt:a.p.name.localeCompare(b.p.name,'ru'))
 return title('Клиенты',a.length+' в базе',btn('new','Записать','primary','add'))+
 `<div class="pane"><div class="filters"><label class="find">${I('search')}<input type="search" id="filter" aria-label="Поиск клиентов" value="${esc(q)}" placeholder="Имя или телефон"></label>${seg('view',choices.map(([k,l])=>[k,l+' '+a.filter(p=>pred(p,k)).length]),f,'Сегмент клиентов')}</div>
 <div class="listhead clienthead">${['name','visit','balance'].map((key,i)=>btn('order:'+key,['Имя','Последний визит','Баланс'][i],'flat'+(state.clientSort===key?' active':''),'sort')).join('')}</div>
 <div class="clientlist">${info.slice(page*9,page*9+9).map(({p,last,amt})=>`<button class="customer" data-do="go:client/${p.id}">${ava(p.id)}<span class="who"><b>${esc(p.name)}</b><small>${state.clientSort==='visit'&&last.length?date(last[0].date)+' · '+svc(last[0].s).name:esc(p.phone)}</small></span><span class="who"><b>${last.length?date(last[0].date):'Нет визитов'}</b><small>${last.length?svc(last[0].s).name:'Ожидается первый визит'}</small></span><span class="bal-cell ${amt?'':'settled'}">${amt?balanceTag(p.id):'—'}</span>${I('right',16)}</button>`).join('')||empty('search','Совпадений нет','Попробуйте другой запрос.',btn('view:all','Сбросить'))}</div>
 ${pager(info.length,9)}</div>`
}
function pager(n,per){return !n?'':`<div class="pager"><span>${page*per+1}–${Math.min(n,(page+1)*per)} из ${n}</span><div>${ib('page:-1','left','Назад','',page?'':'disabled')+ib('page:1','right','Ещё','',(page+1)*per<n?'':'disabled')}</div></div>`}
const matches=(p,t)=>p.name.toLowerCase().replaceAll('ё','е').includes(t.trim().toLowerCase().replaceAll('ё','е'))||(/\d/.test(t)&&p.phone.replace(/\D/g,'').includes(t.replace(/\D/g,'')))
function clientPage(p){
 if(!p)return clientList()
 const h=historyFor(p.id),next=state.schedule.filter(v=>v.c===p.id&&!v.done).sort(ordered),paid=state.payments.filter(x=>x.c===p.id),credit=balance(p.id),tasks=state.tasks.filter(t=>t.clientId===p.id&&t.result!=='сделано').sort((a,b)=>a.from.localeCompare(b.from))
 const chosen=part||'history',main=p.id==='c-01'
 const body={
 history:()=>h.map(v=>`<button class="history" data-do="go:visit/${v.id}"><span class="dotico">${I('medicine')}</span><span class="who"><b>${svc(v.s).name}</b><small>${date(v.date,'short',true)}${v.lot?' · партия '+batch(v.lot).label:''}</small></span><b>${money(v.fee)}</b>${I('right',16)}</button>`).join('')||empty('today','Приёмов ещё нет','История появится после первого визита.'),
 plan:()=>next.map(v=>btn('go:visit/'+v.id,date(v.date)+' · '+v.time+' · '+svc(v.s).name,'full','calendar')).join('')+tasks.map(taskRow).join('')||empty('calendar','Пока без планов','Выберите следующую дату.',btn('new:'+p.id,'Записать')),
 photos:()=>h.filter(v=>v.photos.length).map(v=>`<div class="album"><h4>${date(v.date,'short',true)} · ${svc(v.s).name}</h4><div class="photos">${v.photos.map(k=>photo(v.c,k==='до'?'before':'after')).join('')}</div></div>`).join('')||empty('image','Снимков ещё нет','Фотографии появятся после приёма.'),
 cash:()=>row('Поступления с учётом возвратов',money(sum(paid,'amount')))+row('Начислено',money(sum(h,'fee')))+row(credit<0?'Долг':'Аванс',money(Math.abs(credit)),'total')+paid.slice().reverse().map(v=>row(date(v.date)+' · '+v.type,money(v.amount))).join('')
 }
 return `<div class="backline">${btn('go:clients','Клиенты','flat','prev')}</div>`+title(esc(p.name),esc(p.phone)+' · '+esc(p.source),btn('new:'+p.id,'Записать','primary','add'))+
 `<div class="daygrid clientgrid"><div class="pane"><div class="tab">${[['history','История'],['plan','План'],['photos','Фото'],['cash','Расчёты']].map(([k,s])=>btn('go:client/'+p.id+'/'+k,s,'flat','','aria-pressed="'+(k===chosen)+'"')).join('')}</div><div class="pad tabcontent">${(body[chosen]||body.history)()}</div></div>
 <div class="stack"><div class="pane pad">${split('<h3>Клиент</h3>',balanceTag(p.id))}${main?`<div class="progressline"><span>Курс процедур</span><b>${Math.min(4,h.filter(v=>['v-0001','v-0002','v-0003'].includes(v.id)).length)} из 4</b></div>${bars(h.filter(v=>['v-0001','v-0002','v-0003'].includes(v.id)).length)}`:''}
 ${next.length?btn('go:visit/'+next[0].id,date(next[0].date)+' · '+next[0].time,'soft full','day'):''}
 ${tasks.length?btn('task:'+tasks[0].id,'Написать '+date(tasks[0].from),'full','chat'):''}
 ${p.contraindications?note('alert',esc(p.contraindications),'warn'):''}${p.notes?'<p class="muted space">'+esc(p.notes)+'</p>':''}
 </div></div></div>`
}
function stockPage(){
 const items=preps.map(s=>{
 const b=state.batches.filter(p=>p.prepId===s.id),remain=sum(b,qty),value=sum(b,k=>qty(k)*k.unitCost),used=sum(live().filter(v=>v.date>=shift(now,-29)&&batch(v.lot)?.prepId===s.id),'qty')
 return {s,b,remain,value,used,next:b.filter(x=>qty(x)>0).sort((a,b)=>a.expires.localeCompare(b.expires))[0]}
 }).sort((a,b)=>b.value-a.value)
 let t=state.stockfilter
 const subset=items.filter(m=>t==='all'||(t==='low'?m.remain<m.used:t==='left'?m.remain>0:!m.remain))
 return title('Препараты','Остаток на '+date(now)+' · по себестоимости',btn('receive','Приход','primary','add'))+
 `<div class="pane"><div class="stocktop"><div><small>На складе</small><strong>${money(sum(items,'value'))}</strong></div><div><small>Партий в наличии</small><strong>${state.batches.filter(b=>qty(b)>0).length}</strong></div><div><small>Списано за 30 дней</small><strong>${money(sum(live().filter(v=>v.date>=shift(now,-29)),'cost'))}</strong></div></div>
 <div class="filters">${seg('stockfilter',[['all','Все'],['low','Мало'],['left','В наличии'],['out','Нет запаса']],t,'Остатки')}<span class="muted">Шкала — запас относительно расхода за 30 дней, до 100 %</span></div>
 ${subset.map(({s,b,remain,value,used,next})=>`<button class="stockrow" data-do="lots:${s.id}"><span class="dotico">${I('box',22)}</span><span class="who"><b>${s.name}</b><small>${next?'Партия '+next.label+' · до '+date(next.expires,'short',true):'Нет в наличии'}</small></span><span class="stockmeter"><span><b>${remain} шт.</b><small>Расход ${used} шт.</small></span><i><em style="width:${100*remain/Math.max(1,used,remain)}%"></em></i></span><span class="stockvalue"><b>${money(value)}</b>${remain<used?pill('Мало','warn'):''}</span>${I('right',16)}</button>`).join('')||empty('stock','Подходящих партий нет','Выберите другой фильтр.')}</div>`
}
function tasksPage(){
 const list=state.tasks.filter(t=>state.taskfilter==='done'?t.result==='сделано':t.result!=='сделано'&&(state.taskfilter==='next'?t.from>now:t.from<=now)).sort((a,b)=>a.from.localeCompare(b.from))
 return title('Договорённости','Сроки контактов · '+date(now))+'<div class="pane tasks"><div class="filters">'+seg('taskfilter',[['due','К выполнению'],['next','Позже'],['done','Готово']],state.taskfilter,'Срок')+'</div>'+ (list.map(taskRow).join('')||empty('done','Список пуст','Задачи появятся при выборе следующего шага.'))+'</div>'
}
function servicesPage(){return title('Услуги','Длительность и стоимость визита')+'<div class="pane">'+services.map(s=>`<button class="service" data-do="service:${s.id}"><span class="who"><b>${s.name}</b><small>${s.minutes} мин${s.coursePrice?' · в курсе '+money(s.coursePrice):''}</small></span><b>${money(s.price)}</b>${I('right',16)}</button>`).join('')+'</div>'}
function settings(){return title('Настройки','Ойдин Рашидова · учебный кабинет')+`<div class="pane pad settings"><h3>Вид кабинета</h3>${row('Оформление',seg('color',[['light','День'],['dark','Ночь']],state.color,'Цветовая тема'))}
 ${btn('go:services','Услуги','full','list')+btn('go:tasks','Договорённости','full','chat')+btn('help','Горячие клавиши','full','info')}
 <div class="sectionrule"><h3>Учебный режим</h3><p class="muted space">Дата примера — 19 ноября 2026 года. Все люди, фотографии и платежи вымышлены. Изменения действуют только в этой вкладке. При сбросе вернутся исходные данные.</p>${btn('reset','Вернуть исходный день','full','reset')}</div></div>`}
