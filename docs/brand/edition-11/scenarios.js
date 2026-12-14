;(()=>{
const {$,$$,fmt,toast}=GDK,{I,cash,row,btn,act,click,modal,esc,table,appear}=G11
G11.stockCard=p=>{
 const dlg=modal(p.name,`<div class="v-stack"><div class="v-info">${I('batch')}В наличии ${fmt(p.leftQty)} шт. на ${cash(p.leftAmount)}</div>${table({heads:['Серия','Осталось','Цена, сум'],body:p.series.map(s=>[s.series,s.left,s.unitCost])})}<div class="v-sub">Серия → дата списания → клиент</div><div>${p.series.flatMap(s=>s.who.map(v=>row(esc(v.client),esc(s.label)+' · '+esc(v.date)))).join('')||'Списаний нет'}</div></div>`)
}
G11.receive=()=>{
 const d=modal('Приход препарата',`<div class="v-stack"><p class="v-sub">Проверка учебной поставки от 10 ноября</p><div>${row('Препарат','Ревиталь HA 2 мл')+row('Партия','B')}</div>${G11.field('qtynew','Получено, шт.','5','money')+G11.field('amountnew','Стоимость поставки','2 500 000','money')}<div aria-live="polite" class="v-info"></div>${btn('Проверить приход','confirm','btn-primary')}</div>`)
 const qty=$('#vf-qtynew',d),cost=$('#vf-amountnew',d)
 $('.unit',qty.parentElement).textContent='шт.'
 function calc(){
 const a=Number(qty.value.replace(/\s/g,'')),c=Number(cost.value.replace(/\s/g,''))
 const ok=[a,c].every(n=>Number.isSafeInteger(n)&&n>0&&n<=1e9)
 $('button[data-vact]',d).disabled=!ok
 $('.v-info',d).textContent=ok?'За единицу '+(c%a?'≈ ':'')+cash(Math.round(c/a)):'Количество и стоимость должны быть положительными целыми числами.'
 }
 qty.oninput=cost.oninput=calc;calc()
 act(d,(k,b)=>{b.disabled=true;b.textContent='Проверено · склад не изменён';qty.readOnly=cost.readOnly=true})
}
const icons=$('#ico-stage')
if(icons){
 const t=document.createElement('div');t.className='v-iconquery'
 t.innerHTML=`<div class="input">${I('search')}<input type="search" aria-label="Поиск по значкам" placeholder="Поиск · партия, склад, оплата"></div><span role="status" class="v-sub"></span>`
 icons.before(t)
 const all=$$('.ico-c',icons)
 const filter=()=>{
 const q=$('input',t).value.toLowerCase().trim().replaceAll('ё','е')
 let count=0
 all.forEach(b=>{b.hidden=!(b.textContent+' '+b.dataset.copy).toLowerCase().replaceAll('ё','е').includes(q);if(!b.hidden)count++})
 $$('.ico-grid',icons).forEach(g=>{g.hidden=!$('.ico-c:not([hidden])',g);if(g.previousElementSibling.matches('.pal-title'))g.previousElementSibling.hidden=g.hidden})
 $('[role=status]',t).textContent=count?'Найдено '+count+' из '+all.length:'Нет совпадений'
 }
 $('input',t).oninput=filter;filter()
 click(icons,'.ico-c',b=>{all.forEach(x=>x.removeAttribute('data-picked'));b.setAttribute('data-picked','');$('.ico-big').innerHTML=I(b.dataset.copy)})
}
const atlas=$('#states .atlas-wrap')
if(atlas){
 const states=$$('thead th',$('.atlas',atlas)).slice(1).map(c=>c.textContent)
 const f=document.createElement('div');f.className='v-chiprow';f.setAttribute('role','group');f.setAttribute('aria-label','Показать состояние')
 f.innerHTML=['Все состояния',...states].map((n,i)=>`<button data-idx="${i}" aria-pressed="${!i}">${n}</button>`).join('');atlas.before(f)
 const select=i=>{
 $$('button',f).forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)))
 $$('.atlas',atlas).forEach(tb=>{
 tb.classList.toggle('v-isolate',!!i)
 $$('tr',tb).forEach(tr=>[...tr.children].forEach((td,k)=>td.hidden=!!(i&&k&&k!==i&&(k!==1||i===1))))
 tb.closest('.atlas-scroll').scrollLeft=0
 })
 }
 click(f,'button',b=>select(+b.dataset.idx))
 if(innerWidth<630)select(6)
}
const states={ok:'Оплачено',issue:'Долг 300 000 сум',now:'Сейчас',plan:'Согласовано',later:'Отложено'}
$$('#details .tag:not(:has(svg)),#domain .tag:not(:has(svg)),.app .tag:not(:has(svg))').forEach(t=>{
 const s=t.textContent.trim(),k=/Закрыт|Готово|Оплачено|Сделано/.test(s)?'check':/Долг/.test(s)?'debt':/Аванс/.test(s)?'advance':/Согласовано|Записан/.test(s)?'today':/Ждёт|Отложено/.test(s)?'clock':null
 if(k)t.insertAdjacentHTML('afterbegin',I(k))
})
const period=$('#period [data-period]')
if(period){
 const note=document.createElement('p');note.className='v-period-note v-info'
 $('.pp-cal',period).after(note)
 const update=()=>{
 const comparing=$('[data-pp-cmp]',period)?.getAttribute('aria-checked')==='true'
 note.innerHTML=I('today')+'<span>'+(comparing?'Заливка — выбранные даты. Черта отмечает даты сравнения, когда они видны в календаре.':'Выбран один период. Сравнение выключено.')+'</span>'
 }
 update();period.addEventListener('click',()=>requestAnimationFrame(update))
}
const demo=$('#practice')
if(demo){
 const node=document.createElement('ol');node.className='v-steps'
 node.innerHTML=['Запись','Фото','Оплата','Итог'].map((s,i)=>`<li><span>${i+1}</span>${s}</li>`).join('')
 $('#x-practice').before(node)
 const update=()=>{
 const b=$('[data-turn]',demo),stage=b?+b.dataset.turn-1:3
 $$('li',node).forEach((li,i)=>{li.classList.toggle('v-skip',i>stage);li.classList.toggle('v-done',i<stage);if(i===stage)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');$('span',li).innerHTML=i<stage?I('check'):String(i+1)})
 const after=$('#x-practice .x-scenario')
 if(after)appear(after,180,4)
 }
 new MutationObserver(update).observe($('#x-practice'),{childList:true});update()
}
const roll=$('#course-ledger')
if(roll){
 const labels=['Списано','Осталось']
 $$('.x-batches>div',roll).forEach(b=>{
 const count=$$('.x-stock .left',b).length
 b.insertAdjacentHTML('beforeend',`<div class="v-markers"><span>${labels[0]} · ${5-count}</span><span>${labels[1]} · ${count}</span></div>`)
 })
}
const atlasNav=$('#screen-client')
if(atlasNav)$$('.x-summary button',atlasNav).forEach(b=>{b.textContent='Связаться 10 декабря · план';b.insertAdjacentHTML('beforeend',I('chevron-right'))})
$$('.frame .app .app-cta .btn-primary[data-busy]').forEach(b=>{
 const save=b.onclick
 if(!save)return
 b.onclick=()=>{
 if(b.disabled||b.hasAttribute('aria-busy'))return
 b.setAttribute('aria-busy','true')
 const prev=b.innerHTML;b.textContent='Сохраняем…'
 const app=b.closest('.app'),body=$('.app-body',app)
 if(body)body.inert=true
 const frame=b.closest('.frame-in')
 setTimeout(()=>{
 b.removeAttribute('aria-busy');b.innerHTML=prev;if(body)body.inert=false
 if(!b.isConnected||!b.offsetWidth)return
 save();const receipt=$('.done-card',frame)
 if(receipt){appear(receipt);const host=receipt.closest('.app-body');if(host)host.scrollTop=0}
 },520)
 }
})
const kpi=$('#kpi')
if(kpi)$$('.kpi',kpi).forEach((tile,i)=>{
 tile.insertAdjacentHTML('beforeend','<span class="v-kpi-arrow">'+I('arrow-up-right')+'</span>')
 const a=$('.kpi-d small',tile)
 if(a&&i>3)a.textContent='к остатку на 23 октября'
})
$$('#screen-finance .app .mt.x-kpi').forEach(t=>t.insertAdjacentHTML('beforeend','<span class="v-kpi-arrow">'+I('arrow-up-right')+'</span>'))
const check=$('#review #x-list')
if(check){
 const tests=[['fields','Сменить сумму, проверить долг и переплату'],['buttons','Проверить двойное нажатие, ошибку и повтор'],['photos','Поставить разделитель стрелками и вернуть в центр'],['charts','Прочитать точную сумму по дню без наведения'],['tables','Сверить выделение на двух страницах'],['motion','Проверить движения в замедлении'],['stock-area','Раскрыть сведения о партии на узкой ширине']]
 const box=document.createElement('div');box.className='v-review'
 box.innerHTML='<h3>Дополнительная проверка компонентов</h3>'+tests.map(([id,t])=>`<div class="v-row"><label class="v-check"><input type="checkbox" data-test11="${id}">${t}</label><a href="#${id}">Проверить</a></div>`).join('')+'<div class="v-row"><span role="status"></span>'+btn('Сбросить','reset','btn-sm')+'</div>'
 check.parentElement.append(box)
 const q=$$('input',box),update=()=>{$('[role=status]',box).textContent='Проверено '+q.filter(x=>x.checked).length+' из '+q.length}
 q.forEach(i=>{try{i.checked=localStorage.getItem('v11t/'+i.dataset.test11)==='yes'}catch{}i.onchange=()=>{try{localStorage.setItem('v11t/'+i.dataset.test11,i.checked?'yes':'no')}catch{}update()}})
 update();act(box,()=>q.forEach(i=>{i.checked=false;i.onchange()}))
}
const grid=$('.v8-an')
if(grid)grid.addEventListener('gd:tab',()=>requestAnimationFrame(()=>GDK.placeAll()))
})()
