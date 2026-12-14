// Самостоятельные примеры издания 10. Без сетевых запросов.
;(()=>{
const {$,$$,fmt,toast}=GDK,root=document.documentElement
const get=k=>{try{return localStorage.getItem('glow10-'+k)}catch{}}
const put=(k,v)=>{try{localStorage.setItem('glow10-'+k,v)}catch{}}
const icon=k=>`<svg class="i" aria-hidden="true"><use href="#i-${k}"/></svg>`
const row=(s,v)=>`<div><span>${s}</span><b>${v}</b></div>`
const money=n=>fmt(n)+' сум'
const wave=n=>`<div class="x-wave" aria-hidden="true">${[1,2,3,4].map(j=>`<span class="${j<=n?'filled':''}">${Array.from({length:14},(_,i)=>`<i style="--height:${Math.round(44+54*Math.sin(Math.PI*i/13))}%"></i>`).join('')}</span>`).join('')}</div>`
const mark=(key,v)=>$$('[data-'+key+']').forEach(b=>b.setAttribute('aria-pressed',b.getAttribute('data-'+key)===String(v)))
function choose(h,save=false){
 root.classList.add('no-tr');root.dataset.hue=h
 if(save)try{localStorage.setItem('gd-v10-hue',h)}catch{}
 mark('hue-pick',h);mark('set-theme',root.dataset.theme)
 $$('meta[name=theme-color]').forEach(m=>m.content=getComputedStyle(root).getPropertyValue('--bg').trim())
 void root.offsetWidth;setTimeout(()=>root.classList.remove('no-tr'),90)
}
choose(root.dataset.hue)
document.addEventListener('gd:theme',()=>choose(root.dataset.hue))
$$('.sw-row div').forEach(b=>{if(!/^#[0-9a-f]{6}$/i.test(b.textContent.trim()))return;b.dataset.copy=b.textContent.trim();b.setAttribute('role','button');b.tabIndex=0;b.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();b.click()}}})
$$('#toc a').forEach(a=>{const c=document.getElementById(a.dataset.toc);a._keywords=(c?.textContent||'').toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ')})
if($('#x-vars'))$('#x-vars').oninput=e=>{
 let found=0;$$('[data-var]').forEach(r=>{r.hidden=!r.dataset.var.includes(e.target.value.toLowerCase().trim().replace(/^--/,''));if(!r.hidden)found++})
 $('#x-vars-empty').hidden=!!found
}
function save(k){
 const css=getComputedStyle(root)
 let item=xFiles[k]
 if(['master','compact'].includes(k)){
 let el=$(k==='master'?'.x-hgroup svg':'.rail .x-logo')||$('.x-sign svg')
 const svg=el.cloneNode(true);svg.removeAttribute('class');svg.setAttribute('fill',css.getPropertyValue('--accent-ink').trim())
 item=[`glow-${k}-${root.dataset.hue}-${root.dataset.theme}.svg`,'image/svg+xml',new XMLSerializer().serializeToString(svg)]
 }
 const a=document.createElement('a')
 if(k==='cover'){a.href=css.getPropertyValue('--art').trim().replace(/^url\(["']?|["']?\)$/g,'');a.download=root.dataset.hue+'-'+root.dataset.theme+'.webp'}
 else{a.href=URL.createObjectURL(new Blob([item[2]],{type:item[1]}));a.download=item[0]}
 a.click();if(k!=="cover")setTimeout(()=>URL.revokeObjectURL(a.href),2000)
}
function modal(html){
 $('#x-zoom').innerHTML=html;$('#x-dialog').showModal()
}
const portrait=(i,s)=>`<button data-picture="${i}" data-caption="${s}"><i style="--photo:var(--img-${i})"></i>${s}</button>`
const twin=`<div class="x-pair">${portrait('before','До')}${portrait('after','После')}</div>`
function course(n){
 if(!$('#x-ribs'))return
 let [q,amt,note]=[[1,3,'Первая процедура. Списан один шприц партии A.'],[2,2,'Вторая процедура. Остаток партии A исчерпан.'],[2,2,'Перенос на 19 ноября. Списаний нет.'],[3,1,'Третья процедура. В партии B осталось четыре шприца.'],[3,0,'Курс прерван. Пересчёт и возврат закрыли аванс.']][n]
 $('#x-ribs').innerHTML=wave(q);$('#x-course').textContent=`Пройдено ${q} из 4`
 $('#x-course-note').innerHTML=`<b>Аванс ${money(amt*1e6)}</b><p>${note}</p>`;mark('event',n)
}
course(3)
function ledger(n){
 if(!$('#x-ledger'))return
 const cash=4000000-n*400000,rev=3000000+n*600000
 $('#x-ledger').innerHTML=`<div class="g2"><div class="x-led">${row('Аванс 1 сентября',money(4000000))+row('Три процедуры',money(-3000000))+row('Пересчёт',money(-600000*n))+row('Возврат',money(-400000*n))}</div><div class="x-snap">${row('Касса',money(cash))+row('Выручка',money(rev))+row('Остаток аванса',money(cash-rev))+row('После затрат',money(rev-1300000))}</div></div>`;mark('final',n)
}
ledger(0)
function admin(n){
 if(!$('#x-admin'))return
 const [label,desc,rule]=[['Кабинетов пока нет','Здесь появятся название кабинета, тариф и состояние доступа.','Содержимое визитов остаётся закрытым.'],['Оплат пока нет','Здесь учитываются поступления за использование сервиса и срок подписки.','Суммы за процедуры не попадают в этот раздел.'],['Новых обращений нет','Здесь появятся обращения специалистов и ответы поддержки.','Для проверки просим номер обращения без фото и данных клиентов.']][n]
 $('#x-admin').innerHTML=`<h3>${label}</h3><p>${desc}</p><p class="x-help">${rule}</p>`;mark('op',n)
}
admin(0)
let shot=false,phase=0
function practice(n){
 const wrap=$('#x-practice');if(!wrap)return
 phase=n
 const closed=phase===3
 const next=(key,t)=>`<button class="btn btn-primary btn-lg" data-turn="${key}">${t}${icon('arrow-right')}</button>`
 const left=[
 '<h3>Дилноза Юсупова</h3><p>19 ноября · биоревитализация · 3 из 4</p>'+row('Прошлый визит','8 октября · партия A')+next(1,'Открыть приём'),
 '<h3>Прошлый визит</h3><p>8 октября · процедура 2 · партия A</p>'+twin+`<p>${shot?'Учебный снимок добавлен.':'Вместо камеры используем учебный снимок.'}</p>`+next(2,shot?'К закрытию':'Добавить фото «до»'),
 '<h3>Закрытие приёма</h3>'+row('Партия B','1 из 5 шт.')+row('Из аванса',money(1e6))+row('К оплате',money(0))+row('Следующий этап','Через 3–4 недели')+'<p>После визита останется 1 000 000 сум аванса и 4 шприца.</p>'+next(3,'Завершить приём'),
 '<h3>Приём закрыт</h3>'+row('Аванс',money(1e6))+row('Партия B','Осталось 4 шт.')+row('План','3 из 4')+'<p>Написать о следующем визите 10 декабря. Точная дата пока не согласована.</p><button class="btn" data-reset>Повторить пример</button>',
 '<h3>Нет связи</h3><p class="x-warn">Не сохранено. Снимок и введённые данные остались в черновике.</p>'+row('К списанию','Партия B · 1 шт.')+row('Из аванса',money(1e6))+next(3,'Восстановить связь и повторить')
 ][phase]
 wrap.innerHTML=`<div class="g2"><div class="x-scenario">${left}</div><div class="x-snap" role="status"><p>${closed?'После приёма':'До сохранения'}</p>${wave(closed?3:2)}${row('Пройдено',closed?'3 из 4':'2 из 4')+row('Аванс',money(closed?1e6:2e6))+row('Партия B',closed?'4 шт.':'5 шт.')+row('Фото «до»',closed?'Сохранено':shot?'В черновике':'Нет снимка')}</div></div>`
 $('#x-offline').disabled=phase===3||phase===4
}
practice(0)
const qs=$$('[data-q]')
function totals(){if($('#x-total'))$('#x-total').textContent='Проверено '+qs.filter(q=>q.checked).length+' из '+qs.length}
qs.forEach(q=>{q.checked=get(q.dataset.q)==='1';q.onchange=()=>{put(q.dataset.q,q.checked?'1':'0');totals()}});totals()
document.addEventListener('click',async e=>{
 const b=e.target.closest('button,[data-copy]');if(!b)return
 const d=b.dataset
 if(d.huePick)choose(d.huePick,true)
 if(d.file)save(d.file)
 if(d.copy){try{await navigator.clipboard.writeText(d.copy);toast('Скопировано '+d.copy)}catch{modal('<p>Код цвета</p><input class="x-date" readonly value="'+d.copy+'">');$('#x-dialog input').select()}}
 if(d.event!==undefined)course(+d.event)
 if(d.final!==undefined)ledger(+d.final)
 if(d.op!==undefined)admin(+d.op)
 if(d.picture){modal(`<h3>${d.caption}</h3><div class="x-zoomed" style="--photo:var(--img-${d.picture})"></div><p class="cap">Учебное фото · 8 октября</p>`)}
 if(d.dismiss!==undefined)$('#x-dialog').close()
 if(d.clear!==undefined){qs.forEach(q=>{q.checked=false;q.onchange()})}
 if(d.reset!==undefined){shot=false;$('#x-offline').checked=false;practice(0)}
 if(d.turn!==undefined&&b.isConnected){
 const next=+d.turn
 if(next===2)shot=true
 if(phase===4)$('#x-offline').checked=false
 practice(next===3&&$('#x-offline').checked?4:next)
 $('#x-practice').focus({preventScroll:true});if($('#x-practice').getBoundingClientRect().top<68)$('#x-practice').scrollIntoView()
 }
})
// Полноразмерные макеты. Каждая рамка имеет независимый черновик.
function jump(id,device){
 const section=$('#'+id);if(!section)return
 const button=$('[data-role=dev] [data-v='+device+']',section)
 if(button)button.click()
 $('#toc a[data-toc="'+id+'"]').click()
 if(button)requestAnimationFrame(()=>{const bar=$('.screen-demo',section);scrollBy(0,bar.getBoundingClientRect().top-82)})
}
$$('.app-side .side-brand').forEach(a=>{const logo=$('.wordmark svg');if(logo)a.innerHTML=logo.outerHTML})
const target=['screen-today','clients-area','stock-area','screen-finance','analytics-area']
$$('.frame .app').forEach(app=>{
 const device=app.closest('.frame').dataset.kind
 const go=(b,id)=>{if(b)b.onclick=e=>{e.preventDefault();e.stopPropagation();jump(id,device)}}
 ;['.app-side a','.app-tabbar button'].forEach(s=>$$(s,app).forEach((b,i)=>{if(i<5)go(b,target[i])}))
 go($('.app-back',app),app.closest('#screen-close')?'screen-visit':'screen-today')
 const now=$('.appt.is-now',app)
 if(now){
 go(now,'screen-visit')
 $('.appt-sub',now).textContent='Биоревитализация · 3 из 4'
 $('.appt-end',now).insertAdjacentHTML('beforeend','<small class="x-count">Открыть →</small>')
 const stack=now.parentElement,done=$$('.appt.is-done',stack)
 if(done.length){const t=document.createElement('button');t.className='x-past';t.textContent='Завершённые · '+done.length;t.setAttribute('aria-expanded','false')
 done.forEach(n=>n.hidden=true);stack.prepend(t);t.onclick=()=>{let fold=t.getAttribute('aria-expanded')==='true';t.setAttribute('aria-expanded',!fold);done.forEach(n=>n.hidden=fold)}}
 }
 if(app.closest('#screen-visit')){
 $$('.photo',app).forEach((b,i)=>{if(!b.querySelector('.ph'))return;b.onclick=()=>modal(`<h3>8 октября · ${i?'После':'До'}</h3><div class="x-zoomed" style="--photo:var(--img-${i?'after':'before'})"></div>`)})
 $$('.app-cta .btn-primary',app).forEach(b=>go(b,'screen-close'))
 $$('.app-cta button:not(.btn-primary)',app).forEach(b=>go(b,'practice'))
 const balance=$('.hero-num',app)
 if(balance){balance.parentNode.querySelector('.bal').outerHTML=wave(2);const col=balance.closest('.app-col')
 col.firstElementChild.insertAdjacentHTML('beforeend','<div class="x-label">После процедуры останется 1 000 000 сум</div>')}
 }
 if(app.closest('#screen-client')){
 const tabs=$('.tabs',app);if(!tabs)return
 const col=tabs.parentElement,other=col.nextElementSibling,old=$('.tl',col)
 const plan=other.children[1],account=other.firstElementChild
 const summary=document.createElement('div');summary.className='x-summary'
 summary.innerHTML=`<div><span>Курс · 3 из 4</span><b>Аванс 1 000 000 сум</b></div>${wave(3)}<button>Написать 10 декабря ${icon('chevron-right')}</button>`
 col.prepend(summary)
 const content=document.createElement('div');tabs.after(content)
 const buttons=$$('button',tabs)
 buttons.forEach((b,i)=>{b.onclick=()=>{
 old.hidden=i!==0
 content.innerHTML=['',plan.outerHTML,'<p class="x-label">8 октября · учебная пара из истории</p>'+twin,account.outerHTML][i]
 if(i===1||i===3)other.children[i===1?1:0].hidden=true
 if(i!==1)plan.hidden=false
 if(i!==3)account.hidden=false
 content.querySelectorAll('[hidden]').forEach(x=>x.hidden=false)
 }})
 summary.querySelector('button').onclick=()=>buttons[1].click()
 }
 if(app.closest('#screen-finance')){
 const tiles=$$('.mt',app);if(!tiles[0]?.querySelector('[data-spark]'))return
 const m=GD.months.at(-1),j=GD.prev.days[22]
 tiles.forEach((tile,i)=>{
 const val=m[['cash','revenue','margin','advancesEnd','debtsEnd'][i]]
 const diff=i<2?val-[j.cumCash,j.cumRevenue][i]:null
 const head=$('.kpi-l',tile).innerText||$('.kpi-l',tile).textContent
 $('.kpi-v b',tile).textContent=String(val/1e6).replace('.',',')
 $('.kpi-d',tile).innerHTML=`<span class="x-time">${diff!==null?(diff>0?'+':'')+fmt(diff)+' к октябрю':'на 23 ноября'}</span>`
 const spark=$('[data-spark]',tile);spark.remove()
 tile.classList.add('x-kpi');tile.tabIndex=0;tile.setAttribute('role','button')
 tile.onclick=()=>modal(`<h3>${head}</h3><div class="x-led">${row('На 23 ноября',money(val))}${i<2?row('За 1–23 октября',money(val-diff))+row('Разница',money(diff)):''}</div><p class="cap">Учебный кабинет · суммы в сумах</p>`)
 tile.onkeydown=e=>{if(['Enter',' '].includes(e.key)){e.preventDefault();tile.click()}}
 })
 const chart=$('.cc-head p',app);if(chart)chart.textContent='1–23 ноября и 1–23 октября · млн сум'
 const group=$('.btn-group',app);if(group)group.outerHTML='<span class="tag tag-accent">Месяц идёт</span>'
 $('.app-sub',app).textContent='1–23 ноября 2026 · суммы в млн сум'
 }
})
$$('#screen-close [data-close]').forEach(box=>{
 const app=box.closest('.app'),pay=$('input[inputmode=numeric]',box),label=$('.switch',box),step=$('.stepper',box)
 const note=document.createElement('div');note.className='x-inv';step.parentElement.after(note)
 label.outerHTML='<div class="x-help"><b>1 000 000 сум из аванса</b> · доплата не нужна</div>'
 const win=$$('[data-window]',box),msg=win[0].parentElement.nextElementSibling
 const options=['3–6 декабря · примерное окно','10–17 декабря · примерное окно','Выберите дату','Без напоминания']
 const day=document.createElement('input');day.type='date';day.className='x-date';day.min='2026-11-20';day.hidden=true;day.setAttribute('aria-label','Следующая дата');msg.after(day)
 let choice=1
 const error=!!box.closest('[data-sstate=error]')
 const submit=$$('.app-cta [data-async]',app)
 submit.forEach(b=>{b.removeAttribute('data-async');b.removeAttribute('data-toast')})
 const output=$('[data-left]',box),rows=$$('.ledger-r .m b',box)
 const summary=$('.cta-sum b',app)
 let cost,left,count,paid
 function calc(){
 const raw=pay.value.replace(/[ \u00a0\u202f]/g,''),invalid=!/^\d{0,12}$/.test(raw)
 paid=invalid?0:Number(raw);left=1e6+paid
 pay.setAttribute('aria-invalid',String(invalid))
 const num=$('output',step);count=Number(num.textContent);cost=count*500000
 $('small',step).textContent=count===1?'шприц':count===5?'шприцев':'шприца'
 note.innerHTML=`<span>Останется ${5-count} из 5 шт.</span><b>Затраты ${money(cost)}</b>`
 $$('.batch .cells i',box).forEach((x,i)=>x.classList.toggle('now',i<count))
 output.dataset.now=left;output.textContent=fmt(left)
 if(rows[2])rows[2].textContent=fmt(paid)
 if(rows[3])rows[3].textContent=fmt(left)
 summary.textContent=money(left)
 $('[data-bar-left]',box).style.setProperty('--v',left/1e6)
 const needsDay=choice===2&&(!day.value||!day.validity.valid)
 const warning=invalid?'Введите целую сумму до 12 цифр.':needsDay?'Укажите дату после 19 ноября.':paid?'Вся доплата увеличит аванс.':''
 const valid=!invalid&&!needsDay&&!error
 submit.forEach(b=>b.disabled=!valid)
 let help=$('.x-paid',box);if(!help){help=document.createElement('div');help.className='x-paid x-extra';help.setAttribute('role','status');pay.parentElement.after(help)}
 help.textContent=warning
 }
 pay.oninput=calc;day.oninput=calc
 win.forEach((b,i)=>b.onclick=()=>{choice=i;day.hidden=i!==2;msg.textContent=options[i];calc()})
 step.addEventListener('gd:step',calc);calc()
 submit.forEach(b=>b.onclick=()=>{
 if(b.disabled)return
 const done=app.closest('.frame-in').querySelector('[data-sstate=empty] .kv')
 done.innerHTML=`${icon('advance')}<div><b>Аванс 2 000 000 → ${money(left)}</b><small>Получено сейчас ${money(paid)}</small></div>${icon('batch')}<div><b>Партия B · осталось ${5-count} из 5</b><small>Затраты ${money(cost)}</small></div>${icon('course')}<div><b>Процедура 3 из 4 завершена</b><small>${choice===2?day.value:options[choice]}</small></div>`
 $('#screen-close [data-role=sstate] [data-v=empty]').click()
 })
})
$$('#screen-close .done-card').forEach(c=>$$('.btn',c.closest('.app')).forEach((b,i)=>b.onclick=()=>jump(i?'screen-today':'screen-client',c.closest('.frame').dataset.kind)))
$$('.screen-demo [data-sstate=error] .banner-bad button').forEach(b=>b.onclick=()=>$('[data-role=sstate] [data-v=data]',b.closest('.screen-demo')).click())
GDK.placeAll()
})()
