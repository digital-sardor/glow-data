;(()=>{
const {esc,I,row,modal}=G11
const {$$,$,fmt}=GDK
const el=$('#operator .x-owner')
if(!el)return
const list=P12.owner
const stat={active:'Активен',trial:'Пробный',overdue:'Просрочено',cancelled:'Отменён',blocked:'Заблокирован'}
const color={active:'good',trial:'accent',overdue:'warn',cancelled:'line',blocked:'bad'}
const cond={all:()=>true,overdue:m=>m.status==='overdue',quiet:m=>!['blocked','cancelled'].includes(m.status)&&m.silent>=7,trial:m=>m.status==='trial',active:m=>m.status==='active'}
const header={all:'Все кабинеты',active:'Активные',trial:'Пробный период',overdue:'Просрочили оплату',quiet:'Без входа от 7 дней'}
const price=m=>m.tier==='pro'?'Pro':'Базовый'
const day=m=>m.silent===0?'Сегодня':m.silent===1?'Вчера':new Date(Date.UTC(2026,10,24-m.silent)).toLocaleDateString('ru',{day:'numeric',month:'short',timeZone:'UTC'})
const container=document.createElement('div');container.className='o12'
const wrap=document.createElement('details')
wrap.className='o12-empty'
wrap.innerHTML='<summary>Как выглядит новый сервис без данных</summary>'
el.before(container,wrap)
wrap.append(el)
let view='all',filter='',offset=0,sort='recent'
container.innerHTML=`<div class="o12-head"><div><h3>Кабинеты</h3><p>Состояние подписок · 24 ноября 2026</p></div><span>${I('lock')}Только сводные данные</span></div><div class="o12-metrics">${Object.keys(cond).map(k=>`<button data-condition="${k}"><span>${header[k]}</span><b>${list.filter(cond[k]).length}</b></button>`).join('')}</div>
 <div class="o12-tools"><label class="input">${I('search')}<input type="search" placeholder="Кабинет или город" aria-label="Кабинет или город"></label><select aria-label="Порядок кабинетов"><option value="recent">Давно не заходили</option><option value="most">Больше приёмов</option><option value="az">По названию</option></select></div>
 <div id="orgs"></div><div class="o12-page"><span role="status"></span><button class="icon-btn" data-turn-owner="-1" aria-label="Предыдущие кабинеты">${I('chevron-left')}</button><button class="icon-btn" data-turn-owner="1" aria-label="Следующие кабинеты">${I('chevron-right')}</button></div>`
const show=()=>{
 const a=list.filter(cond[view]).filter(m=>(m.name+' '+m.city).toLowerCase().includes(filter)).sort((a,b)=>sort==='az'?a.name.localeCompare(b.name,'ru'):sort==='most'?b.visits-a.visits:b.silent-a.silent)
 const group=a.slice(offset,offset+7)
 $$('.o12-metrics button',container).forEach(b=>b.setAttribute('aria-pressed',b.dataset.condition===view))
 $('#orgs').innerHTML=group.length?`<div class="o12-org o12-label"><span>Название</span><span>Подписка</span><span>Тариф</span><span>Последний вход</span><span>Приёмы · 30 дн.</span></div>`+group.map(m=>`<button class="o12-org" data-org="${m.id}"><span><b>${esc(m.name)}</b><small>${esc(m.city)}</small></span><span class="tag tag-${color[m.status]}">${stat[m.status]}</span><span>${price(m)}</span><span>${day(m)}</span><span>${m.visits}</span>${I('chevron-right')}</button>`).join(''):'<p class="o12-none">Нет совпадений. Измените запрос или выберите «Все кабинеты».</p>'
 $('.o12-page span',container).textContent=a.length?(offset+1)+'–'+(offset+group.length)+' из '+a.length:'Найдено 0'
 $('[data-turn-owner="-1"]').disabled=!offset;$('[data-turn-owner="1"]').disabled=offset+group.length>=a.length
}
$('input',container).oninput=e=>{filter=e.target.value.toLowerCase().trim();offset=0;show()}
$('select',container).onchange=e=>{sort=e.target.value;offset=0;show()}
container.onclick=e=>{
 const b=e.target.closest('button');if(!b)return
 const d=b.dataset
 if(d.condition){view=d.condition;offset=0;show()}
 if(d.turnOwner){offset+=Number(d.turnOwner)*7;show()}
 if(d.org){
 const m=list.find(r=>r.id===+d.org)
 modal(m.name,row('Город',esc(m.city))+row('Тариф',price(m))+row('Подписка',stat[m.status])+row('Вход',day(m))+row('Приёмов за 30 дней',fmt(m.visits))+row('Регистрация',m.age+' дн. назад')+'<p class="cap">Личные данные и фотографии клиентов в панели владельца не показываются.</p>')
 }
}
show()
})()
