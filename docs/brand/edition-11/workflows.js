;(()=>{
const {$,$$,fmt,toast}=GDK,{I,row,btn,act,click,cash,esc,modal,pics,showPhoto,chooseDate,previewClient,table,appear}=G11
const d=GD.clients[0],date=t=>new Date(t+'T12:00:00').toLocaleDateString('ru',{month:'long',day:'numeric'})
const jump=id=>$('#toc a[data-toc="'+id+'"]')?.click()
const dateStamp=r=>date(r.date)
const $$op=$('.tbl[data-table=ops]')
const sales=(list,k)=>list.reduce((n,o)=>n+o[k],0)
let selection=[]
function opTotals(root,rows,selected){
 const el=$('.v-totals',root)
 if(!el)return
 selection=selected
 const source=selected.length?selected:rows
 const shown=selected.filter(x=>rows.some(y=>y.id===x.id)).length
 const key=selected.length?'Выбрано':rows.length===GD.ops.length?'Операции':'По фильтру'
 el.innerHTML=`<div><span>${key}</span><b>${source.length} <small>из ${GD.ops.length}</small></b></div>${[['Касса','cash'],['Выручка','revenue']].map(([l,k])=>`<div><span>${l}</span><b>${fmt(sales(source,k))} <small>сум</small></b></div>`).join('')}`
 const bulk=$('.tbl-bulk',root)
 if(selected.length){
 const clear=$('[data-clear]',bulk)
 bulk.innerHTML=`<span>Выбранные строки · ${selected.length}${shown<selected.length?' · вне фильтра '+(selected.length-shown):''}</span><button class="btn btn-sm" data-inspect>Сверить суммы</button>`
 if(clear)bulk.append(clear)
 }
}
G11.opTotals=opTotals
function reverse(b){
 const tr=b.closest('tr[data-x]'),op=tr?GD.ops.find(r=>r.id===tr.dataset.x):null
 const v=op?(op.cash||op.revenue):400000
 const dlg=modal('Обратная запись',`<div class="v-stack"><p class="v-sub">${esc(op?op.client+' · '+dateStamp(op):'Пример коррекции')} · ${op?.cash?'касса':op?'выручка':'касса'}</p><div>${row('Исходная операция',cash(v))+row('Обратная запись',cash(-v))+row('Итог двух записей',cash(0))}</div><p class="v-info">${I('lock')}Исходная строка останется в журнале. Это учебная сверка, ничего не будет отправлено.</p></div><div class="v-dialog-actions">${btn('Отмена','stop')+btn('Показать результат','ok','btn-danger')}</div>`)
 act(dlg,(key,t)=>{if(key==='stop')return dlg.close()
 const out=$('.v-modal-body',dlg)
 out.innerHTML=`<p class="v-info ok">${I('check')}Коррекция в примере рассчитана.</p>${row('Исходная запись',cash(v))+row('Коррекция',cash(-v))}<div class="v-dialog-actions">${btn('Закрыть','stop','btn-primary')}</div>`
 $('[data-vact=stop]',dlg).focus()
 })
}
G11.reverse=reverse
function book(){
 const dlg=modal('Записать клиента',`<div class="v-stack"><label class="field">Клиент<select class="x-date" data-person>${GD.clients.map(c=>`<option value="${c.id}">${esc(c.name)}</option>`).join('')}</select></label><label class="field">Услуга<select class="x-date" data-service>${GD.services.year.rows.map(r=>`<option ${r.name===d.lastService?'selected':''}>${esc(r.name)}</option>`).join('')}</select></label><label class="field">Дата и время<input class="x-date" type="datetime-local" value="2026-12-10T11:30" min="2026-11-20T00:00" required></label><span class="v-sub">Учебная запись. Клиенту ничего не отправится.</span><p role="status"></p></div><div class="v-dialog-actions">${btn('Отмена','stop')+btn('Проверить запись','ok','btn-primary')}</div>`)
 act(dlg,(k,b)=>{
 if(k==='stop')return dlg.close()
 const input=$('input',dlg);if(!input.value||!input.validity.valid){$('[role=status]',dlg).textContent='Выберите дату после 19 ноября и укажите время.';input.focus();return}
 const result=$('.v-modal-body',dlg),t=new Date(input.value)
 result.innerHTML=`<div class="v-info ok">${I('check')}Запись подготовлена в примере</div>${row('Клиент',esc($('[data-person]',dlg).selectedOptions[0].textContent))+row('Услуга',esc($('[data-service]',dlg).value))+row('Дата',t.toLocaleString('ru',{month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'}))}<div class="v-dialog-actions">${btn('Готово','stop','btn-primary')}</div>`
 $('[data-vact=stop]',result).focus()
 })
}
G11.book=book
function batch(){
 const list=GD.batches.filter(b=>b.left)
 modal('Партии в наличии',table({heads:['Препарат','Партия','Осталось','Стоимость, сум'],body:list.map(b=>[b.prep,b.label,b.left,b.leftAmount])}),true)
}
G11.batch=batch
if($$op){
 const ops=$$op
 ops.insertAdjacentHTML('afterbegin','<div class="v-totals" aria-live="polite"></div>')
 opTotals(ops,GD.ops,[])
 $('.tbl-tools .meta span',ops).lastChild.textContent='1–23 ноября 2026'
 click(ops,'[data-inspect]',()=>{
 modal('Выбранные операции',table({heads:['Клиент','Событие','Касса','Выручка'],body:selection.map(r=>[r.client,r.kind,r.cash,r.revenue]).concat([['Итого','сум',sales(selection,'cash'),sales(selection,'revenue')]])}),true)
 })
 click(ops,'[data-act=client]',b=>{const op=GD.ops.find(t=>t.id===b.closest('tr').dataset.x);previewClient(GD.clients.find(z=>z.id===op.cid))})
 const search=$('[data-q]',ops)
 search.insertAdjacentHTML('afterend','<button type="button" data-emptyquery class="icon-btn icon-btn-sm" hidden aria-label="Очистить поиск">'+I('close')+'</button>')
 const clear=$('[data-emptyquery]',ops)
 search.addEventListener('input',()=>clear.hidden=!search.value)
 clear.onclick=()=>{search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));search.focus()}
 ops.addEventListener('keydown',e=>{if(e.key==='Escape'){let t=$('tr.r.is-open',ops);if(t){t.click();t.focus()}else if(search.value)clear.click()}})
}
const tab=$('#tables [data-ctable]')
if(tab){
 let list=document.createElement('div');list.className='v-toolbar';list.innerHTML=`<b>Клиенты</b><span class="v-sub">${GD.clients.length} в учебном кабинете</span><label class="v-check"><input type="checkbox" data-room>Больше воздуха</label>`
 tab.prepend(list);$('[data-room]',tab).onchange=e=>tab.classList.toggle('v-roomy',e.target.checked)
}
function syncDate(b){chooseDate('Перенести визит',v=>{b.textContent=v;toast('Учебная дата изменена')})}
const nav=$('#navigation')
if(nav){
 const tabs=['Сегодня','Клиенты','Препараты','Финансы','Аналитика']
 const sub=['Дилноза · 11:30',GD.clients.length+' клиентов','Партия B · 4 шт.',cash(GD.months.at(-1).cash),GD.year.clients+' клиента за период']
 const targets=['screen-today','clients-area','stock-area','screen-finance','analytics-area']
 const slots=[...nav.querySelectorAll('div')].filter(x=>x.childElementCount===0&&x.textContent.toLowerCase().includes('содержание экрана'))
 function select(n){
 slots.forEach(slot=>{slot.innerHTML=`<div class="v-navslot"><strong>${tabs[n]}</strong><span>${sub[n]}</span></div><a href="#${targets[n]}">К разделу</a>`;slot.style.cssText='padding:12px;text-align:center;min-height:114px;display:grid;align-content:center'})
 for(const rail of $$('nav',nav))$$('a,button',rail).forEach((el,i)=>{if(i<5){if(i===n)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')}})
 }
 $$('nav',nav).forEach(r=>$$('a,button',r).forEach((b,i)=>{if(i<5)b.onclick=e=>{e.preventDefault();e.stopPropagation();select(i)}}))
 select(0)
 const panels=$$('.tab-panel',nav)
 const texts=[GD.dilnoza.ledger.slice().reverse().map(r=>row(dateStamp(r)+' · '+r.title,cash(r.revenue||r.cash))).join(''),row('Выполнено','3 из 4')+row('Следующий шаг','10–17 декабря')+row('Связаться','10 декабря'),pics(),row('Получено',cash(4e6))+row('Начислено',cash(3e6))+row('Аванс',cash(1e6))]
 panels.forEach((a,i)=>a.innerHTML=texts[i])
}
const domain=$('#domain')
if(domain){
 const pick=$$('.batch',domain)
 if(pick.length){
 const text=document.createElement('div');text.className='v-info';text.setAttribute('role','status');pick.at(-1).after(text)
 pick.forEach(b=>b.onclick=()=>{
 pick.forEach(r=>r.setAttribute('aria-pressed',r===b));const k=$('.batch-letter',b).textContent.trim(),prep=$('.appt-name',b).textContent.trim()
 const bt=GD.batches.find(q=>q.label===k&&q.left>0&&prep.includes(q.prep))||GD.batches.find(q=>q.label===k&&q.left>0)
 text.textContent=bt?'Партия '+bt.label+' · в наличии '+bt.left+' шт. · стоимость единицы '+cash(bt.unitCost):'Выбрано · '+prep
 })
 pick[0].click()
 }
 $$('.agree',domain).forEach(a=>{const ck=$('input',a);if(ck){ck.checked=a.classList.contains('is-done');ck.onchange=()=>a.classList.toggle('is-done',ck.checked)}})
}
function findClient(b){
 const txt=b.textContent
 const c=GD.clients.find(r=>txt.includes(r.name))
 if(c)previewClient(c)
}
click(document,'#domain .appt,#domain .lrow,.app .appt:not(.is-now)',findClient)
const photo=$('#photos')
if(photo){
 const ba=$('.ba',photo),wrap=document.createElement('div')
 wrap.className='v-photo-tools';wrap.innerHTML=btn('До','100','btn-sm')+btn('Поровну','50','btn-sm')+btn('После','0','btn-sm')+'<output>До · 50 %</output>'
 ba.after(wrap)
 act(wrap,(k)=>ba.dispatchEvent(new KeyboardEvent('keydown',{key:k==='100'?'End':k==='0'?'Home':'5',bubbles:true})))
 ba.addEventListener('keydown',e=>{if(e.key==='5'){ba.style.setProperty('--p','50%');ba.setAttribute('aria-valuenow',50);ba.setAttribute('aria-valuetext','До и после поровну')}})
 new MutationObserver(()=>{$('output',wrap).textContent='До · '+ba.getAttribute('aria-valuenow')+' %'}).observe(ba,{attributes:true,attributeFilter:['aria-valuenow']})
 $$('.photo:not(.photo-add)',photo).forEach((b,i)=>b.onclick=()=>showPhoto(i))
 const extra=$('.photo-add',photo);if(extra)extra.onclick=()=>{
 const has=extra.hasAttribute('data-trial');extra.toggleAttribute('data-trial',!has);extra.innerHTML=has?I('camera')+'Снять «контроль»':I('check')+'Контроль в черновике · убрать'
 }
}

click(document,'#details .banner .btn,#errors button',b=>{
 let t=b.textContent.trim()
 if(t.includes('Повторить'))G11.retry(b)
 else if(t.includes('Открыть итог'))jump('course-ledger')
 else if(t.includes('Сегодня'))jump('screen-today')
 else if(t.includes('Войти'))modal('Учебный вход','<p>Сессия завершена. В книге нет формы настоящего входа. Введённые значения примера остались в форме.</p>')
})
click(document,'[data-refetch-run]',b=>{
 if(b.disabled)return
 const el=$('[data-refetch]');b.disabled=true;el.classList.add('busy');el.setAttribute('aria-busy','true')
 setTimeout(()=>{const october=el.dataset.show!=='oct';el.dataset.show=october?'oct':'nov';const m=GD.months.at(october?-2:-1)
 $('.kpi-l',el).textContent='Касса · '+(october?'октябрь':'1–23 ноября')
 $('.kpi-v',el).textContent=cash(m.cash);let s=$('[data-spark]',el)
 GDK.spark(s,GD.months.slice(0,october?-1:undefined).map(a=>a.cash/1e6))
 b.lastChild.textContent=october?'К ноябрю':'К октябрю';el.classList.remove('busy');el.removeAttribute('aria-busy');b.disabled=false
 },680)
})
click(document,'[data-busy-demo]',b=>{
 if(b.disabled)return
 b.disabled=true;b.setAttribute('aria-busy','true');b.textContent='Сохраняем…'
 setTimeout(()=>{b.removeAttribute('aria-busy');b.textContent='Приём закрыт';setTimeout(()=>{b.textContent='Завершить приём';b.disabled=false},1600)},720)
})
// Закрытая панель не удерживает клавиатурный фокус.
$$('.sheet-host').forEach(host=>{
 const sh=$('.sheet',host);if(!sh)return
 sh.setAttribute('role','dialog');sh.setAttribute('aria-label','Выбор партии')
 sh.addEventListener('keydown',e=>{
 if(e.key!=='Tab')return
 const nodes=$$('button:not(:disabled),input:not(:disabled)',sh)
 if(e.shiftKey&&document.activeElement===nodes[0]){e.preventDefault();nodes.at(-1).focus()}
 if(!e.shiftKey&&document.activeElement===nodes.at(-1)){e.preventDefault();nodes[0].focus()}
 })
 click(sh,'.batch',b=>{$('[data-sheet-open]',host).innerHTML=I('check')+'Партия B · изменить'})
})
const profile=$('#profile')
if(profile){
 $$('.pm-i',profile).forEach(b=>b.onclick=()=>{
 if(b.textContent.includes('Выйти')){
 const d=modal('Выйти из кабинета?',`<p>В примере сессия останется открытой.</p><div class="v-dialog-actions">${btn('Остаться','stop')+btn('Выйти','ok','btn-danger')}</div>`)
 act(d,k=>{d.close();if(k==='ok')toast('Показан учебный выход')})
 }else if(b.textContent.includes('шаг'))jump('onboarding')
 else modal('Имя и кабинет',row('Специалист','Ойдин Рашидова')+row('Кабинет','На Чиланзаре'))
 })
}
const onb=$('#onboarding')
if(onb){
 $$('button',onb).forEach(b=>{
 const t=b.textContent.trim()
 if(t.includes('Записать'))b.onclick=book
 else if(t.includes('Добавить пре'))b.onclick=batch
 else if(t.includes('Показать на'))b.onclick=()=>jump('practice')
 else if(t==='Понятно')b.onclick=()=>{b.disabled=true;b.textContent='Подсказка прочитана'}
 else if(t.includes('Первые шаги'))b.onclick=()=>jump('onboarding')
 else if(b.getAttribute('aria-label')?.includes('Скрыть'))b.onclick=()=>{const box=b.closest('.card,.ob-box,.ob-card')||b.parentElement.parentElement;box.hidden=true;toast('Шаги скрыты',{action:'Вернуть',onAction:()=>box.hidden=false})}
 })
}
const menu=$('#overlays .menu')
if(menu){
 const open=menu.parentElement.querySelector('.icon-btn')
 if(open){open.setAttribute('aria-expanded','true');open.onclick=()=>{menu.hidden=!menu.hidden;open.setAttribute('aria-expanded',String(!menu.hidden));if(!menu.hidden)appear(menu)}}
 click(menu,'button',b=>{
 const s=b.textContent
 if(s.includes('Обрат'))reverse(b)
 else if(s.includes('Перен'))syncDate(b)
 else if(s.includes('Напис'))modal('Черновик для Дилнозы','<p>Дилноза, добрый день. Подойдёт ли вам следующая неделя для визита?</p><p class="cap">Отправка из книги недоступна.</p>')
 else book()
 })
}
$$('#overlays .dialog,#feedback .dialog,#profile .dialog').forEach(d=>{
 const actions=$$('button',d)
 actions.forEach(b=>{b.removeAttribute('data-toast')
 b.addEventListener('click',()=>{
 const t=b.textContent.trim()
 if(t.includes('Отмен')||t.includes('Оста')){toast('Действие отменено');return}
 if(b.disabled)return

 const result=document.createElement('div');result.className='v-info ok';result.setAttribute('role','status')
 result.textContent=t.includes('Вый')?'Выход подтверждён в примере.':'Подтверждение принято в примере. Реальных операций нет.'
 const again=document.createElement('button');again.className='btn btn-sm';again.textContent='Начать снова'
 for(const a of actions)a.disabled=true
 d.append(result,again);again.focus()
 again.onclick=()=>{result.remove();again.remove();actions.forEach(a=>a.disabled=false);const box=$('[data-over-ok]',d);if(box){box.checked=false;box.dispatchEvent(new Event('change',{bubbles:true}))};actions[0]?.focus()}
 })
 })
})
// Навигация в образцах кабинета.
const first=$('#screen-today')
$$('.app .app-top .app-sub').forEach(s=>{if(s.textContent.includes('+998'))s.textContent=s.textContent.split(' · ')[0]})
$$('.app .app-top button[aria-label="Поиск"]').forEach(b=>b.onclick=()=>{
 const p=modal('Поиск клиента',G11.field('lookup','Имя или телефон','','search','','search')+'<div class="v-searchlist"></div>')
 const q=$('input',p),res=$('.v-searchlist',p)
 const run=()=>{res.innerHTML=GD.clients.filter(c=>(c.name+' '+c.phone).toLowerCase().includes(q.value.trim().toLowerCase())).map(c=>`<button data-id="${c.id}">${esc(c.name)}${I('chevron-right')}</button>`).join('')||'<span class="v-info">Никого не нашли</span>'}
 click(res,'button',b=>{p.close();previewClient(GD.clients.find(c=>c.id===b.dataset.id))});q.oninput=run;run();q.focus()
})
$$('#screen-client .app .app-cta button,#screen-today .app .btn-primary,#responsive .app .btn-primary').forEach(b=>b.onclick=book)
$$('#screen-today .app,#responsive .app').forEach(app=>{
 const wk=$('.wk',app);if(!wk)return
 const all=$$('button',wk),stack=$('.appt',app)?.parentElement
 if(!stack)return
 const heading=stack.previousElementSibling
 all.forEach((day,i)=>day.onclick=()=>{
 all.forEach(a=>a.removeAttribute('aria-current'));day.setAttribute('aria-current','date')
 const original=day.querySelector('b')?.textContent==='19'
 stack.hidden=!original;heading.hidden=!original
 $('.v-daymsg',app)?.remove()
 if(!original){
 const msg=document.createElement('div');msg.className='v-daymsg v-inset';msg.innerHTML='<h4>'+esc(day.getAttribute('aria-label'))+'</h4><p class="cap">Подробные записи показаны для 19 ноября.</p>'+btn('Вернуться к 19 ноября','back','btn-sm')
 stack.after(msg);$('button',msg).onclick=()=>all.find(n=>$('b',n)?.textContent==='19').click()
 }
 })
 const sum=$('.sum',app)
 if(sum){
 const visits=GD.demoDay.visits,idx=visits.findIndex(v=>v.firstName==='Дилноза')
 const total=sales(visits,'amount'),finished=sales(visits.slice(0,idx),'amount')
 sum.innerHTML=`<div><small>Проведено</small><b>${idx} из ${visits.length}</b></div><div><small>По плану, сум</small><b>${fmt(total)}</b></div><div><small>Выручка, сум</small><b>${fmt(finished)}</b></div>`
 }
})
$$('.app .app-cta .btn,.app .app-top .btn,.app .app-top .icon-btn').forEach(b=>{
 if(b.onclick)return
 const t=b.textContent+' '+(b.getAttribute('aria-label')||'')
 if(t.includes('Записать'))b.onclick=book
 else if(/Звон|звон|Телеф|писать/.test(t))b.onclick=()=>modal('Связь с клиентом','<p>Дилноза Юсупова</p><p class="cap">Для вымышленных контактов звонки и сообщения отключены.</p>')
})
$$('#screen-client .tl .pair').forEach(pair=>$$('.photo',pair).forEach((b,i)=>{b.tabIndex=0;b.setAttribute('role','button');b.setAttribute('aria-label',i?'После':'До');b.onclick=()=>showPhoto(i);b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showPhoto(i)}}}))
$$('#screen-close .app').forEach(app=>{
 const p=$('input[inputmode=numeric]',app)
 if(!p)return
 const previous=p.oninput
 p.oninput=()=>{
 previous?.()
 const invalid=p.getAttribute('aria-invalid')==='true'
 if(invalid)$$('.cta-sum b,[data-left],.ledger-r.total .m b',app).forEach(n=>n.textContent='—')
 }
 const photo=$('.chip:not([data-window])',app)
 if(photo)photo.onclick=()=>{photo.textContent='Снимок в черновике';photo.disabled=true}
})
$$('#screen-finance .app').forEach(app=>{
 const k=$$('.mt',app)
 k.slice(0,2).forEach((tile,i)=>{
 const t=$('.x-time',tile);if(!t)return
 const key=i?'revenue':'cash',diff=GD.months.at(-1)[key]-GD.matched.at(-2)[key]
 t.textContent='+'+fmt(diff)+' сум · к 1–23 окт.'
 })
})
$$('.v8-cl,.v8-st,.v8-card').forEach(host=>$$('button',host).forEach(b=>{
 const t=b.textContent.trim()
 if(t==='Новый клиент')b.onclick=()=>{const dlg=modal('Новый клиент',G11.field('new-name','Имя клиента','Дилноза Юсупова')+'<p class="cap">Только вымышленные данные.</p><div class="v-dialog-actions">'+btn('Проверить имя','check','btn-primary')+'</div>');act(dlg,()=>{const name=$('input',dlg).value.trim();G11.info($('input',dlg),name?GD.clients.some(c=>c.name===name)?'Имя уже есть в списке. Проверьте карточку.':'Имя заполнено. Данные не записаны.':'Укажите имя.',!name)})}
 if(t==='Приход'&&!b.hasAttribute('data-st-receive'))b.onclick=()=>G11.receive()
}))
})()
