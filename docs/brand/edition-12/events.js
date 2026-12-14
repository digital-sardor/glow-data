const layer=$('#layer')
function toast(s){clearTimeout(timer);let t=$('#notice');t.textContent=s;t.classList.add('show');timer=setTimeout(()=>t.classList.remove('show'),3000)}
function modal(t,body,focus=''){
 if(!layer.open)returnFocus=document.activeElement
 layer.innerHTML=`<div class="dialogtop"><h2 id="dlHead">${esc(t)}</h2>${ib('dismiss','x','Закрыть')}</div><div class="dialogbody">${body}</div>`
 if(!layer.open)layer.showModal()
 layer.scrollTop=0
 if(focus)$(focus)?.focus({preventScroll:true})
}
layer.addEventListener('close',()=>{if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true})})
layer.addEventListener('click',e=>{if(e.target===layer){const r=layer.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)layer.close()}})
function closeModal(){if(layer.open)layer.close()}
function go(url){
 closeModal()
 if(embedded){setRoute(url);return}
 if(location.hash==='#'+url)setRoute(url)
 else location.hash=url
}
function setRoute(url){
 let old=route
 ;[route,arg='',part='']=url.replace(/^#/,'').split('/')
 if(!Object.hasOwn(names,route))route='day'
 if(old!==route){q='';page=0;selectedDay=-1;state.table='all'}
 render();window.scrollTo(0,0)
}
function render(){
 document.documentElement.dataset.theme=state.color;document.body.dataset.route=route
 nav()
 $('#desk').innerHTML=({day:dayPage,clients:clientList,client:()=>clientPage(person(arg)),visit:()=>visitPage(visit(arg)),close:()=>visitPage(visit(arg),true),money:finances,reports:analytics,stock:stockPage,tasks:tasksPage,services:servicesPage,profile:settings})[route]()
 updateReceipt();plot();persist()
 document.title=names[route]+' · Glow Data'
}
function openSearch(){
 modal('Поиск по кабинету',`<label class="find">${I('search')}<input id="query" type="search" aria-label="Клиент, услуга или раздел" placeholder="Клиент, услуга или раздел"></label><div id="matches"></div>`,'#query')
 function draw(){
 const q=$('#query').value.trim().toLowerCase(),navs=[...links,['tasks','Договорённости'],['services','Услуги']]
 const content=navs.filter(x=>x[1].toLowerCase().includes(q)).map(([k,t])=>btn('go:'+k,t,'result',k==='tasks'?'chat':k==='services'?'list':k)).join('')+
 state.people.filter(p=>matches(p,q)).slice(0,8).map(p=>btn('go:client/'+p.id,esc(p.name),'result','person')).join('')+
 services.filter(s=>q&&s.name.toLowerCase().includes(q)).map(s=>btn('service:'+s.id,s.name,'result','medicine')).join('')
 $('#matches').innerHTML=content||'<p class="muted space">Ничего не найдено</p>'
 }
 $('#query').oninput=draw
 $('#query').onkeydown=e=>{let b=$('#matches button');if(e.key==='Enter')b?.click();if(e.key==='ArrowDown'){e.preventDefault();b?.focus()}}
 draw()
}
function task(id){
 const t=state.tasks.find(a=>a.id===id)
 if(!t)return
 modal('Договорённость',clientButton(person(t.clientId),range(t.from,t.to))+`<div class="notebox">${esc(t.text)}</div><span class="muted">Клиенту ничего не отправится.</span>${btn('taskDone:'+id,t.result==='сделано'?'Вернуть к выполнению':'Отметить выполненной','primary full','check')}`)
}
function form(body,text,cb){
 modal(text,`<form id="inputForm" class="stack">${body}<div class="error" role="alert" id="formError"></div><button type="submit" class="btn primary full">${I('check')}Сохранить</button></form>`)
 $('#inputForm').onsubmit=e=>{e.preventDefault();const a=Object.fromEntries(new FormData(e.target));let err=cb(a);if(err)$('#formError').textContent=err}
}
function booking(c,id){
 const existing=id&&visit(id)
 let client=existing?.c||c||'c-01',service=existing?.s||person(client)&&historyFor(client)[0]?.s||'s-consult'
 const when=existing?.date||(state.date<now?now:state.date)
 const who=`<label class="field">Клиент<select name="c" ${existing?'disabled':''}>${state.people.map(p=>`<option ${p.id===client?'selected':''} value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label>`
 const which=`<label class="field">Услуга<select name="s" id="newService" ${existing?'disabled':''}>${services.map(s=>`<option value="${s.id}" ${s.id===service?'selected':''}>${s.name}</option>`).join('')}</select></label>`
 form(who+which+`<div class="dateFields"><label class="field">Дата<input type="date" name="date" value="${when}" min="${now}" max="2027-12-31" required></label><label class="field">Начало<input type="time" name="time" value="${existing?.time||'13:00'}" required></label></div><div id="duration"></div>`,existing?'Перенос записи':'Новая запись',a=>{
 if(existing){a.s=service;a.c=client}
 let start=fmtTime(a.time),finish=start+svc(a.s).minutes
 if(a.date===now&&a.time<'11:30'||a.date<now)return 'Укажите время после начала текущего приёма.'
 if(finish>1440)return 'Приём должен закончиться в этот день.'
 const busy=state.schedule.find(v=>v.date===a.date&&v.id!==id&&fmtTime(v.time)<finish&&fmtTime(v.time)+svc(v.s).minutes>start)
 if(busy)return 'Пересечение с записью на '+busy.time+'. Выберите другое время.'
 let v=existing||{id:'extra-'+Date.now(),fee:svc(a.s).price,done:false,note:'',photos:[],qty:0,lot:'',cost:0}
 Object.assign(v,a,{confirmed:false})
 if(!existing)state.schedule.push(v)
 state.date=a.date;state.selected=v.id;persist();go('day');toast(existing?'Запись перенесена':'Клиент записан на '+date(a.date)+' · '+a.time)
 })
 const update=()=>{let s=svc($('#newService').value);$('#duration').innerHTML=split('<span class="muted">'+s.minutes+' мин</span>','<b>'+money(existing?.fee||s.price)+'</b>')}
 $('#newService').onchange=update;update()
}
function receive(){
 form(`<label class="field">Препарат<select name="prep">${preps.map(p=>`<option value="${p.id}">${p.name}</option>`).join('')}</select></label><label class="field">Серия<input name="series" required maxlength="26" autocomplete="off"></label><div class="dateFields"><label class="field">Количество, шт.<input type="number" name="qty" min="1" max="1000000" required></label><label class="field">Стоимость, сум<input type="number" name="cost" min="1" max="1000000000" required></label></div><label class="field">Срок годности<input type="date" min="${now}" name="until" required></label><p class="muted" id="priceHint">Учебный приход. Укажите общую стоимость.</p>`,'Приход препарата',a=>{
 let name=a.series.trim().toUpperCase()
 if(!/^[A-ZА-ЯЁ0-9 -]+$/u.test(name))return 'Укажите серию буквами и цифрами.'
 if(state.batches.some(b=>b.series===name))return 'Такая серия уже есть в кабинете.'
 if(+a.cost%+a.qty!==0)return 'Для учебного расчёта цена единицы должна быть целой.'
 state.batches.push({id:'lot-'+Date.now(),prepId:a.prep,label:name,series:name,received:now,expires:a.until,qty:+a.qty,unitCost:+a.cost/+a.qty,total:+a.cost})
 state.stockfilter='all';closeModal();render();toast('Приход сохранён в учебном кабинете')
 })
 $('#inputForm').oninput=e=>{const a=Object.fromEntries(new FormData(e.currentTarget));$('#priceHint').textContent=Number(a.qty)>0&&Number(a.cost)>0?'За единицу '+(+a.cost%+a.qty?'≈ ':'')+money(+a.cost/+a.qty):'Укажите количество и общую стоимость.'}
}
function commit(v){
 if(!v||v.done||v.date!==now)return
 const {valid,stockOK,cost,d,b,amt}=compute(v)
 if(!stockOK||!valid)return
 v.done=true;v.cost=cost;v.lot=b?.id||'';v.qty=b?d.qty:0;v.photos=[...(d.before?['до']:[]),...(d.after?['после']:[])]
 if(amt)state.payments.push({visit:v.id,c:v.c,date:now,type:d.method,amount:amt})
 if(d.follow!=='none'){
 const from=shift(now,d.follow==='3'?21:14)
 state.tasks.unshift({id:'f-'+v.id,clientId:v.c,created:now,from,to:shift(from,d.follow==='3'?7:3),result:'ждёт',text:v.id==='v-0003'?'Написать о четвёртой процедуре':'Написать о следующей процедуре'})
 }
 delete state.drafts[v.id]
 state.selected='';state.saved+=1;persist()
 go('visit/'+v.id)
 toast('Приём закрыт · выручка +'+money(v.fee))
}
function tableRows(h,r){
 return `<div class="scroll" tabindex="0"><table><thead><tr>${h.map(l=>'<th>'+l+'</th>').join('')}</tr></thead><tbody>${r.map(t=>'<tr>'+t.map(n=>'<td>'+esc(n)+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
}
function details(k,arg){
 let [a,b,c,d]=period(),r=summarize(a,b),p=summarize(c,d)
 if(k==='lots'){
 const s=prep(arg),bs=state.batches.filter(x=>x.prepId===arg).sort((a,b)=>b.received.localeCompare(a.received))
 modal(s.name,`<p class="muted">По состоянию на ${date(now)} · единица учёта — ${s.unit}</p>`+bs.map(x=>`<details ${qty(x)>0?'open':''}><summary>${esc(x.series)} · ${qty(x)} из ${x.qty}</summary>
 ${row('Годен до',date(x.expires,'short',true))+row('Цена единицы',money(x.unitCost))+row('Стоимость остатка',money(qty(x)*x.unitCost))}
 ${live().filter(v=>v.lot===x.id).sort((a,b)=>ordered(b,a)).map(v=>btn('go:visit/'+v.id,esc(person(v.c).name)+' · '+date(v.date,'short'),'result','medicine')).join('')}</details>`).join(''))
 }
 if(k==='service') {let s=svc(arg);modal(s.name,row('Длительность',s.minutes+' мин')+row('Цена',money(s.price))+(s.coursePrice?row('В курсе',money(s.coursePrice)):'')+(s.prep?row('Препарат',prep(s.prep).name):'')+btn('newFor:'+s.id,'Создать запись','primary full','add'))}
 if(k==='net'){
 const ids=new Set([...r.appointments.map(v=>v.c),...r.pay.map(m=>m.c)])
 const sums=[...ids].map(id=>[id,sum(r.appointments.filter(z=>z.c===id),'fee')-sum(r.pay.filter(z=>z.c===id),'amount')]).filter(s=>s[1]).sort((a,b)=>Math.abs(b[1])-Math.abs(a[1]))
 modal('Выручка и деньги',row('Выручка',money(r.revenue))+row('Получено за вычетом возвратов',money(r.cash))+row('Разница',money(r.revenue-r.cash),'total')+note('info','Услуга в счёт аванса или в долг увеличивает выручку без нового платежа. Платёж за прошлый визит меняет только кассу.')+
 sums.map(([id,n])=>`<button class="diff" data-do="go:client/${id}/cash"><span>${esc(person(id).name)}</span><b>${sign(n)} сум</b></button>`).join(''))
 }
 if(k==='serviceReport'){
 let s=svc(arg),v=r.byService.find(x=>x.s.id===arg),prior=p.byService.find(x=>x.s.id===arg)
 modal(s.name,row(range(a,b),money(v.rev))+row(range(c,d),money(prior.rev))+row('Разница',money(v.rev-prior.rev),'total')+row('Затраты на препараты',money(v.cost))+row('После затрат',money(v.rev-v.cost))+
 r.appointments.filter(m=>m.s===arg).map(m=>btn('go:visit/'+m.id,date(m.date,'short')+' · '+esc(person(m.c).name),'result','right')).join(''))
 }
 if(k==='dayValues'){
 let metric=state.metric
 modal(metrics[metric],'<p class="muted">Накопленный итог за равное число дней'+(metric==='visits'?'':' · сум')+'</p>'+tableRows(['День',range(a,b),range(c,d)],series(r,metric).map((n,i)=>[i+1,num(n),num(series(p,metric)[i])])))
 }
 if(k==='breakdown')modal('Все услуги',tableRows(['Услуга','Визиты','Выручка, сум','Доля'],r.byService.map((x,i)=>[x.s.name,x.n,num(x.rev),percentages(r.byService.map(o=>o.rev))[i]])))
}
document.addEventListener('click',e=>{
 const link=e.target.closest('a[href^="#"]')
 if(link){e.preventDefault();go(link.getAttribute('href').slice(1));return}
 const b=e.target.closest('button[data-do]');if(!b||b.disabled)return
 const [k,id,extra]=b.dataset.do.split(':')
 const v=visit(id)
 if(k==='go')return go(id)
 if(k==='dismiss')return closeModal()
 if(k==='find')return openSearch()
 if(k==='new')return booking(id)
 if(k==='newFor'){booking();$('#newService').value=id;$('#newService').onchange();return}
 if(k==='reschedule')return booking(v.c,id)
 if(k==='receive')return receive()
 if(k==='pickdate')return form(`<label class="field">Дата<input type="date" min="2025-12-01" max="2027-12-31" name="date" value="${state.date}" required></label>`,'Перейти к дате',a=>{state.date=a.date;state.selected='';closeModal();render()})
 if(k==='confirm'){v.confirmed=true;toast('Запись подтверждена')}
 if(k==='pick'){
 if(state.selected===id||innerWidth<=1000)return go('visit/'+id)
 state.selected=id
 }
 if(k==='toggleDone')showDone=!showDone
 if(k==='day'||k==='move'){state.date=k==='day'?id:shift(state.date,Number(id));state.selected='';showDone=false}
 if(k==='order'){state.clientSort=id;page=0}
 if(k==='page')page=Math.max(0,page+(+id))
 if(['range','table','metric','view','stockfilter','taskfilter','color'].includes(k)){state[k]=id;page=0;selectedDay=-1;if(k==='view'&&id==='all')q=''}
 if(k==='theme')state.color=state.color==='dark'?'light':'dark'
 if(k==='task')return task(id)
 if(k==='taskDone'){
 const t=state.tasks.find(x=>x.id===id)
 t.result=t.result==='сделано'?'ждёт':'сделано';closeModal();toast(t.result==='ждёт'?'Возвращено к выполнению':'Отмечено выполненным')
 }
 if(k==='photo')return modal('Учебный снимок · '+(extra==='before'?'до':'после'),`<img class="portrait" alt="Учебный портрет" src="${imgs[id+extra]}"> <p class="tiny dim">Синтетический портрет для демонстрации. Снимки могут повторяться.</p>`)
 if(k==='snap'||k==='after'){
 let dr=draftFor(v),kind=k==='snap'?'before':'after'
 return modal('Фото '+(kind==='before'?'до':'после'),`<img class="portrait" src="${imgs[v.c+kind]}" alt="Учебный снимок"><span class="muted">Синтетический снимок. Камера отключена.</span>${btn('photoSet:'+id+':'+kind,dr[kind]?'Убрать из черновика':'Добавить в черновик','primary full','camera')}`)
 }
 if(k==='photoSet'){let dr=draftFor(v);dr[extra]=!dr[extra];closeModal();toast(dr[extra]?'Снимок добавлен':'Снимок убран')}
 if(k==='qty'||k==='method'||k==='follow'){let draft=draftFor(visit(arg));if(k==='qty')draft.qty=Math.min(qty(batch(draft.lot)),Math.max(1,draft.qty+Number(id)));else draft[k]=id}
 if(k==='commit'){if(!v||v.done)return;b.disabled=true;commit(v);return}
 if(k==='heat'){
 const note=$('#heatNote');const h=+extra+9
 $$('.heatGrid button').forEach(a=>a.setAttribute('aria-pressed',a===b))
 note.textContent=b.getAttribute('aria-label')+' · '+h+':00–'+h+':59';return
 }
 if(['lots','breakdown','net','dayValues','service','serviceReport'].includes(k))return details(k,id)
 if(k==='help')return modal('Клавиатура',row('Поиск','⌘ K / Ctrl K')+row('Новая запись','N')+row('Закрыть окно','Esc')+row('Точки графика','← и →')+row('Начало и конец периода','Home / End'))
 if(k==='reset')return modal('Вернуть исходный день?','<p>Удалятся изменения только в этой учебной вкладке.</p>'+btn('resetOk','Вернуть 19 ноября','primary full'))
 if(k==='resetOk'){closeModal();state=structuredClone(fresh());showDone=false;persist();go('day');return}
 const prev=window.scrollY,key=b.dataset.do,keyboard=e.detail===0
 render()
 if(keyboard)$$('button[data-do]').find(z=>z.dataset.do===key)?.focus({preventScroll:true})
 if(k==='page')$('.pager')?.closest('.pane')?.scrollIntoView({block:'start'})
 else if(k!=='pick')scrollTo(0,prev)
})
document.addEventListener('input',e=>{
 if(e.target.id==='filter'){
 const pos=e.target.selectionStart;q=e.target.value;page=0;$('#desk').innerHTML=clientList();$('#filter').focus({preventScroll:true});$('#filter').setSelectionRange(pos,pos)
 }
 if(e.target.id==='paid'){draftFor(visit(arg)).received=e.target.value;updateReceipt();persist()}
})
document.addEventListener('change',e=>{
 if(e.target.id==='lot'){const d=draftFor(visit(arg));d.lot=e.target.value;d.qty=1;render()}
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&route==='clients'&&q&&!layer.open){q='';page=0;render();$('#filter')?.focus()}
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(!layer.open)openSearch()}
 if(!layer.open&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.key.toLowerCase()==='n'&&!e.target.closest('input,select,textarea')){e.preventDefault();booking()}
 if(layer.open&&e.target.closest('#matches')&&['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();const bs=$$('#matches button');bs[(bs.indexOf(e.target)+(e.key==='ArrowDown'?1:-1)+bs.length)%bs.length]?.focus()}
})
addEventListener('hashchange',()=>setRoute(location.hash))
const resize=new ResizeObserver(()=>requestAnimationFrame(plot));resize.observe($('#desk'))
if(embedded)addEventListener('message',e=>{if(e.source!==parent)return
 if(['light','dark'].includes(e.data?.theme12)){state.color=e.data.theme12;render()}
 if(typeof e.data?.route12==='string')setRoute(e.data.route12)
})
setRoute(location.hash||'day')
