(()=>{
const {$,$$,fmt,toast}=GDK
const G=G11
const I=k=>`<svg class="i" aria-hidden="true"><use href="#i-${k}"/></svg>`
const cash=n=>fmt(n)+' сум'
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const row=(s,v)=>`<div class="v-rowline"><span>${s}</span><b>${v}</b></div>`
const btn=(label,action,kind='',ico='')=>`<button class="btn ${kind}" data-vact="${action}" type="button">${ico?I(ico):''}${label}</button>`
const click=(el,sel,fn)=>el?.addEventListener('click',e=>{let b=e.target.closest(sel);if(b&&el.contains(b))fn(b,e)})
const act=(el,fn)=>click(el,'[data-vact]',(b,e)=>fn(b.dataset.vact,b,e))
function modal(title,html,large=false){
 const d=document.createElement('dialog')
 d.className='v-modal'+(large?' v-large':'');d.setAttribute('aria-label',title)
 d.innerHTML=`<div class="v-top"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-vclose aria-label="Закрыть">${I('close')}</button></div><div class="v-modal-body">${html}</div>`
 const last=document.activeElement
 document.body.append(d);d.showModal()
 $('[data-vclose]',d).onclick=()=>d.close()
 d.addEventListener('close',()=>{d.remove();if(last?.isConnected)last.focus({preventScroll:true})},{once:true})
 d.addEventListener('click',e=>{if(e.target===d){let r=d.getBoundingClientRect();if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)d.close()}})
 G.appear(d,200,matchMedia('(max-width:760px)').matches?14:6);return d
}
function chooseDate(title,done){
 const dlg=modal(title,`<div class="v-stack"><label class="field">Дата визита<input class="x-date" type="date" value="2026-11-19" min="2026-11-19" required></label>${btn('Выбрать дату','date','btn-primary')}</div>`)
 act(dlg,()=>{let i=$('input',dlg);if(!i.reportValidity())return;const t=new Date(i.value+'T12:00:00').toLocaleDateString('ru',{day:'numeric',month:'long',year:'numeric'});done(t);dlg.close()})
}
const human=n=>n===1?'шприц':n<5?'шприца':'шприцев'
function retry(b){
 const wrap=b.closest('.banner,.state,.err-card')||b.parentElement
 if(b.disabled)return
 const prior=wrap.cloneNode(true)
 b.setAttribute('aria-busy','true');b.textContent='Проверяем…';b.disabled=true
 setTimeout(()=>{
 wrap.className='banner banner-good';wrap.setAttribute('role','status')
 wrap.innerHTML=I('success')+'<div><b>Связь восстановлена</b><p>Показаны обновлённые данные.</p></div>'+btn('Повторить сбой','again','btn-sm')
 const again=$('button',wrap);again.onclick=()=>{wrap.replaceWith(prior);$('button',prior)?.focus({preventScroll:true})}
 G.appear(wrap);if(document.activeElement===document.body)again.focus({preventScroll:true})
 },540)
}
function previewClient(c){
 if(!c)return
 const bal=c.balance||0
 const d=modal(c.name,`<div class="v-stack"><div class="v-info">${I('clients')}${esc(c.lastService||'Первый визит впереди')}</div><div>${row('Визиты',c.visits)+row('Выручка',cash(c.revenue))+row(bal>=0?'Аванс':'Долг',cash(Math.abs(bal)))}</div>${c.next?'<p>'+esc(c.next.text)+'</p>':''}${btn('К списку','done','btn-block')}</div>`)
 act(d,()=>d.close())
}
function pics(){return '<div class="v-photos">'+['До','После'].map((s,i)=>`<button type="button" data-ph11="${i}"><span></span>${s}</button>`).join('')+'</div>'}
function showPhoto(i){
 const d=modal('Снимки визита',`<div class="v-photos-full"><div class="x-zoomed" style="--photo:var(--img-${i?'after':'before'})"></div><div class="v-actions">${btn('До','0')+btn('После','1')}</div></div>`)
 function select(j){$('.x-zoomed',d).style.setProperty('--photo','var(--img-'+(j?'after':'before')+')');$$('[data-vact]',d).forEach((b,k)=>{b.classList.toggle('btn-primary',k===j);b.setAttribute('aria-pressed',String(k===j))})}
 act(d,s=>select(+s));select(+i)
}
click(document,'[data-ph11]',b=>showPhoto(+b.dataset.ph11))
Object.assign(G,{I,cash,row,btn,act,click,modal,retry,pics,showPhoto,previewClient,esc,chooseDate,human})
function field(id,label,value='',type='text',tip='',ic=''){
 return `<div class="field"><label for="vf-${id}">${label}</label><div class="input ${type==='money'?'input-money':''}">${ic?I(ic):''}<input id="vf-${id}" type="${type==='money'?'text':type}" value="${value}" ${type==='money'?'inputmode="numeric"':''} autocomplete="off" aria-describedby="vhelp-${id}" placeholder="${id==='tel'?'+998 __ ___-__-__':id==='find'?'Имя или телефон':type==='money'?'0':''}">${type==='money'?'<span class="unit">сум</span>':''}</div><span class="hint" id="vhelp-${id}" aria-live="polite">${tip}</span></div>`
}
function info(input,text,bad=false){
 input.setAttribute('aria-invalid',String(bad))
 let h=$('#'+input.getAttribute('aria-describedby'));h.classList.toggle('hint-error',bad)
 h.textContent=text
}
function moneyInput(input,cb,max=1e9){
 const recalc=()=>{
 const raw=input.value.replace(/[\s\u202f]/g,'')
 const bad=!/^\d*$/.test(raw)||+raw>max
 if(bad){info(input,'Введите целое число от 0 до '+cash(max)+'.',true);cb(null);return}
 input.setAttribute('aria-invalid','false')
 cb(Number(raw))
 }
 input.addEventListener('input',recalc)
 input.addEventListener('blur',()=>{if(input.value&&input.getAttribute('aria-invalid')!=='true')input.value=fmt(Number(input.value.replace(/\s/g,'')))})
 recalc()
}
Object.assign(G,{field,moneyInput,info})
const form=$('#field-lab')
if(form){
 form.className='v-form'
 form.innerHTML=`<div class="v-inset"><div class="v-topline"><h3 class="v-title">Запись</h3><span class="v-sub">Предпросмотр</span></div>
 ${field('find','Найти клиента','','search','','search')+field('name','Имя клиента','Дилноза Юсупова')+field('tel','Телефон · необязательно','','tel','Только учебный номер','phone')}
 <div class="field"><label for="vf-service">Услуга</label><div class="input">${I('syringe')}<select id="vf-service">${GD.services.year.rows.map(s=>`<option ${s.name==='Биоревитализация'?'selected':''}>${esc(s.name)}</option>`).join('')}</select>${I('chevron-down')}</div></div><div class="v-flex v-field-date"><label class="field">Дата<input type="date" class="x-date" value="2026-11-19"></label><label class="field">Начало<input type="time" class="x-date" value="11:30"></label></div><div class="v-row"><span class="v-sub">Данные остаются в примере</span>${btn('Сверить запись','preview','btn-primary')}</div></div>
 <div class="v-inset"><div class="v-topline"><h3 class="v-title">Оплата частями</h3><b>800 000 сум</b></div>
 ${field('paid','Получено сегодня','500 000','money')}
 <div class="v-prices" id="v-price" role="status"></div>
 <div class="v-inline">${[0,5e5,8e5].map(a=>`<button data-amount="${a}">${a===0?'Очистить':a===8e5?'Вся сумма':fmt(a)}</button>`).join('')}</div>
 <div class="v-return"><div class="v-row"><h3 class="v-title">Пример возврата</h3><span class="v-sub">Аванс 1 000 000 сум</span></div></div>
 ${field('return','Сумма возврата','400 000','money')}<div class="v-inline">${btn('Проверить превышение','over','btn-sm')+btn('Весь аванс','max','btn-sm')}</div></div>`
 const paid=$('#vf-paid'),ret=$('#vf-return'),name=$('#vf-name'),phone=$('#vf-tel'),q=$('#vf-find')
 moneyInput(paid,v=>{
 $('#v-price').innerHTML=v===null?'Проверьте введённую сумму':row('Стоимость визита',cash(8e5))+row('Получено',cash(v))+row(v>8e5?'Останется аванс':v<8e5?'Останется долг':'К оплате',cash(Math.abs(v-8e5)))
 if(v!==null)info(paid,v>8e5?'Переплата перейдёт в аванс.':v===8e5?'Визит оплачен полностью.':'Остаток можно принять позже.')
 })
 moneyInput(ret,v=>{if(v!==null)info(ret,v>1e6?'Сверх аванса возникнет долг '+cash(v-1e6)+'. Потребуется подтверждение.':'После возврата останется '+cash(1e6-v)+'.',v>1e6)})
 const change=(i,v)=>{i.value=v;i.dispatchEvent(new Event('input',{bubbles:true}))}
 click(form,'[data-amount]',b=>change(paid,+b.dataset.amount?fmt(+b.dataset.amount):''))
 act(form,s=>{
 if(s!=='preview')return change(ret,s==='over'?'1 200 000':'1 000 000')
 const dt=$('.v-field-date [type=date]'),time=$('.v-field-date [type=time]')
 if(!name.value.trim()){name.focus();info(name,'Укажите имя клиента.',true);return}
 if(phone.value&&phone.value.replace(/\D/g,'').length!==12){phone.focus();info(phone,'Проверьте номер после +998.',true);return}
 for(const input of [dt,time]){input.required=true;if(!input.reportValidity())return}
 modal('Сверка записи',row('Клиент',esc(name.value))+row('Услуга',esc($('#vf-service').value))+row('Дата',new Date(dt.value+'T12:00:00').toLocaleDateString('ru',{day:'numeric',month:'long',year:'numeric'}))+row('Начало',esc(time.value))+'<p class="v-caption">Только проверка. Запись не добавлена в календарь.</p>')
 })
 name.onblur=name.oninput=()=>info(name,name.value.trim()?'':'Укажите имя клиента.',!name.value.trim())
 phone.oninput=()=>{
 let t=phone.value.replace(/\D/g,'').replace(/^998/,'').slice(0,9)
 const caret=phone.selectionStart===phone.value.length
 if(caret&&t)phone.value='+998 '+[t.slice(0,2),t.slice(2,5),t.slice(5,7),t.slice(7)].filter(Boolean).reduce((a,b,i)=>a+(i===1?' ':'-')+b)
 info(phone,'Только учебный номер')
 }
 phone.onblur=()=>{const bad=phone.value&&phone.value.replace(/\D/g,'').length!==12;info(phone,bad?'Проверьте девять цифр после +998.':'Только учебный номер',!!bad)}
 const list=document.createElement('div');list.className='v-searchlist';list.hidden=true;q.closest('.field').append(list)
 function find(){
 let x=q.value.toLowerCase().trim()
 let found=GD.clients.filter(c=>c.name.toLowerCase().includes(x)||c.phone.replace(/\D/g,'').includes(x.replace(/[ +()-]/g,''))&&/\d/.test(x)).slice(0,6)
 list.innerHTML=found.map(c=>`<button data-id="${c.id}">${esc(c.name)}${I('chevron-right')}<small>${c.phone}</small></button>`).join('')||'<span class="v-info">Совпадений нет. Измените запрос.</span>'
 list.hidden=!x;q.setAttribute('aria-expanded',String(!list.hidden))
 }
 q.oninput=find;q.onfocus=find
 click(list,'button',b=>{let c=GD.clients.find(r=>r.id===b.dataset.id);change(name,c.name);change(phone,c.phone);q.value='';list.hidden=true;name.focus()})
 q.closest('.field').onkeydown=e=>{if(e.key==='Escape'){q.value='';q.focus();find()}if((e.key==='ArrowDown'||e.key==='Enter')&&!list.hidden&&e.target===q){e.preventDefault();$('button',list)?.[e.key==='Enter'?'click':'focus']()}}
 q.closest('.field').onfocusout=()=>setTimeout(()=>{if(!q.closest('.field').contains(document.activeElement))list.hidden=true},0)
 $('#fields .stepper')?.addEventListener('gd:step',e=>{$('small',e.target).textContent=human(e.detail)})
 const txt=$('#fields textarea');if(txt)txt.oninput=()=>{$('.hint',txt.parentElement).textContent=txt.value.length+' знаков · учебная заметка до перезагрузки'}
}
const bl=$('#button-lab')
function ticket(el){
 const side=$('[data-savebox]',el),out=$('.v-result',el),slow=$('[data-fail]',el)
 function reset(){side.disabled=false;side.removeAttribute('aria-busy');side.innerHTML=I('check')+'Завершить приём';out.textContent='В этой демонстрации деньги и склад не меняются.';out.dataset.state='idle';slow.disabled=false}
 function save(){
 if(side.disabled||side.getAttribute('aria-busy')==='true')return
 side.disabled=true;side.setAttribute('aria-busy','true');side.innerHTML='<span class="spinner"></span>Сохраняем…';out.textContent='Ждём подтверждения';slow.disabled=true
 setTimeout(()=>{
 side.removeAttribute('aria-busy')
 if(slow.checked){slow.checked=false;side.disabled=false;side.innerHTML=I('refresh')+'Повторить';out.textContent='Нет связи. Введённые данные сохранены в черновике.';out.dataset.state='error'}
 else{side.innerHTML=I('success')+'Приём закрыт';out.dataset.state='done';out.textContent='Остаток аванса 1 000 000 сум. Повтор заблокирован.'}
 G.appear(out)
 },720)
 }
 side.onclick=save
 $('[data-breset]',el).onclick=()=>{if(!side.hasAttribute('aria-busy'))reset()}
 reset()
}
if(bl){
 const variant=(h,p,d)=>`<div class="v-variant"><div><h4>${h}</h4><p class="v-sub">${p}</p></div><div class="v-actions">${d}</div></div>`
 bl.className='v-grid'
 bl.innerHTML=`<div class="v-inset">
 ${variant('Главная','Завершает задачу',btn('Записать клиента','book','btn-primary btn-lg','plus'))}
 ${variant('Вторая','Меняет детали',btn('Перенести','date','','today')+btn('Отмена','cancel','btn-ghost'))}
 ${variant('Опасная','Через подтверждение',btn('Обратная запись','reverse','btn-danger','reverse'))}
 ${variant('Короткая','Внутри строки',btn('Открыть','client','btn-sm','clients')+btn('Партия','batch','btn-sm','batch'))}
 ${variant('Группа','Дата визита','<div class="btn-group"><button class="btn" aria-label="Днём раньше" data-vact="prev">'+I('chevron-left')+'</button><button class="btn" data-vact="today">19 ноября</button><button class="btn" aria-label="Днём позже" data-vact="next">'+I('chevron-right')+'</button></div>')}
 </div><div class="v-inset v-playbill v-try v-ticket"><div class="v-row"><h3 class="v-title">Закрытие приёма</h3><button class="icon-btn" aria-label="Повторить пример" data-breset>${I('refresh')}</button></div>
 <div>${row('Клиент','Дилноза Юсупова')+row('Из аванса',cash(1e6))+row('Препарат','Партия B · 1 шт.')}</div>
 <label class="v-check"><input data-fail type="checkbox">Смоделировать обрыв связи</label>
 <button class="btn btn-lg btn-primary" data-savebox></button><div class="v-result" role="status"></div></div>`
 ticket(bl)
 let date=19
 act(bl,(k,b)=>{
 if(k==='reverse')G.reverse(b)
 if(k==='date')chooseDate('Перенос визита',t=>toast('Новая дата в примере — '+t))
 if(k==='cancel')toast('Изменения отменены')
 if(k==='client')previewClient(GD.clients[0])
 if(k==='book')G.book()
 if(k==='batch')G.batch()
 if(['prev','next','today'].includes(k)){
 date=Math.max(1,Math.min(30,k==='today'?19:date+(k==='next'?1:-1)))
 $('[data-vact=today]',bl).textContent=date+' ноября'
 $('[data-vact=prev]',bl).disabled=date===1;$('[data-vact=next]',bl).disabled=date===30
 }
 })
}
const motion=$('#motion-lab')
if(motion){
 const specs=[
 ['Нажатие','120 / 100 мс','<span class="v-ac">Завершить приём</span>','Сжатие до 97 %. Отпускание короче нажатия.'],
 ['Переключатель','160 мс','<span class="v-demo-switch"><i></i></span>','Бегунок меняет направление сразу при повторном нажатии.'],
 ['Вкладки','200 мс','<span class="v-segment">История <i></i>План</span>','Перемещается отметка. Текст выбранного раздела сразу читается.'],
 ['Меню','180 мс','<span>'+I('edit')+'Изменить запись</span>','Появляется у кнопки. Если места внизу мало, открывается вверх.'],
 ['Нижний лист','320 / 200 мс','<span class="v-sheet"><i></i>Выбрать партию</span>','При прерывании жеста лист возвращается. Повторный захват продолжает движение.'],
 ['Сообщение','400 / 160 мс','<span class="v-message">'+I('success')+'Приём закрыт</span>','Ожидает четыре секунды. На время фокуса или наведения отсчёт останавливается.']]
 motion.innerHTML=`<div class="v-row v-demo-speed"><div class="v-actions">${btn('Показать всё','all','btn-primary','refresh')}<label class="v-check"><input type="checkbox" data-slow>Замедлить ×4</label></div><span class="v-sub" id="v-motion-status"></span></div><div class="v-demos">${specs.map(([n,t,x,d],i)=>`<button data-motion="${i}" aria-pressed="false"><span class="v-theater">${x}</span><span class="v-demo-copy"><span class="v-row"><b>${n}</b><span class="v-sub">${t}</span></span><span class="v-sub">${d}</span></span></button>`).join('')}</div>
 <div class="v-grid"><div class="v-inset"><h3 class="v-title">Без ожидания</h3>${row('Расчёт суммы','Сразу')+row('Сортировка и поиск','Сразу')+row('Клавиатура и смена темы','Сразу')+row('Повторное открытие','Сразу')}</div><div class="v-inset"><h3 class="v-title">Обратная связь</h3>${row('Появление результата','160 мс')+row('Раскрытие показателя','220 мс')+row('Закрытие показателя','160 мс')+row('Вход в окно','200 мс')}</div></div>
 <p class="cap">Отклик замедляется по кривой cubic-bezier(.23, 1, .32, 1), движение листа — cubic-bezier(.32, .72, 0, 1). С клавиатуры и при системном уменьшении движения примеры переключаются сразу.</p>`
 const status=$('#v-motion-status'),slow=$('[data-slow]',motion)
 slow.onchange=()=>motion.classList.toggle('v-slow',slow.checked)
 function replay(b){
 const i=+b.dataset.motion,s=$('.v-theater>span',b)
 const on=b.getAttribute('aria-pressed')==='true'
 b.setAttribute('aria-pressed',String(!on))
 status.textContent=G.still()?'Без движения · состояние изменено':specs[i][0]+' · '+specs[i][1]
 if(G.still()||i===1||i===2)return
 const ms=slow.checked?4:1
 const from=[null,null,null,{transform:'translateY(-7px) scale(.96)',opacity:.15},{transform:'translateY(105%)'},{transform:'translateY(12px) scale(.97)',opacity:.2}][i]
 s.getAnimations().forEach(a=>a.cancel())
 s.style.transformOrigin=i===3?'right top':'center'
 s.animate(i===0?[{transform:'scale(1)'},{transform:'scale(.97)',offset:120/220},{transform:'scale(1)'}]:[from,{transform:'none',opacity:1}],{duration:[220,160,200,180,320,400][i]*ms,easing:i===4?'cubic-bezier(.32,.72,0,1)':i===5?'ease':'cubic-bezier(.23,1,.32,1)'})
 }
 click(motion,'[data-motion]',b=>replay(b));act(motion,()=>$$('[data-motion]',motion).forEach(replay))
}
})()
