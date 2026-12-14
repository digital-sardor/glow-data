// Движение предоплаты. У всех лент один масштаб: 4 млн соответствуют 200 единицам.
;(()=>{
const {$,$$,fmt}=GDK,{I,cash}=G11
const ledger=$('#x-ledger')
if(!ledger)return
const frame=document.createElement('figure')
frame.className='flow-11'
frame.innerHTML=`<figcaption><div><h3>Распределение аванса</h3><p class="v-sub">Дилноза · весь курс</p></div><button type="button" class="btn btn-sm">${I('table')}<span>К расчёту</span></button></figcaption><div class="vf-grid"><div class="vf-origin"><span>Получено 1 сентября</span><b>4 000 000 сум</b></div><div class="vf-map"></div><div class="vf-key"></div></div><div class="vf-bottom" role="status"></div>`
ledger.before(frame)
const labels=['После затрат','Препараты','Осталось на авансе']
const details=['Выручка за вычетом препаратов. Другие расходы здесь не учтены.','Две единицы из партии A по 400 000 и одна из B за 500 000.']
let final=false,active=-1,previous=''
const bars=()=>[final?2300000:1700000,1300000,final?400000:1000000]
const svg=(a,b,h,i)=>`<g data-ribbon="${i}"><path fill="url(#gf${i})" d="M8 ${a} C158 ${a},184 ${b},338 ${b} v${h} C184 ${b+h},158 ${a+h},8 ${a+h}Z"/><rect x="338" y="${b}" width="6" height="${h}" fill="var(--flow${i})" rx="2"/></g>`
function focus(i){
 active=i
 $$('[data-ribbon]',frame).forEach(g=>g.classList.toggle('vf-muted',i!==-1&&+g.dataset.ribbon!==i))
 $$('button[data-fn]',frame).forEach((b,k)=>b.setAttribute('aria-pressed',i===k))
 const vals=bars()
 const t=i===-1?'<b>Выручка '+cash(vals[0]+vals[1])+'</b> · '+(final?'после пересчёта по разовой цене':'три процедуры по цене курса'):details[i]||(final?'После пересчёта вернули 400 000 сум. Остаток аванса равен нулю.':'Эти деньги остаются на следующую процедуру и пока не входят в выручку.')
 $('.vf-bottom',frame).innerHTML=I('info')+'<span>'+t+'</span>'
}
function render(){
 const vals=bars(),title=[...labels];if(final)title[2]='Возвращено'
 const q=$('.vf-map',frame)
 let a=36
 const ribbons=vals.map((n,i)=>{const height=n/20000;let r=svg(a,a-24+i*24,height,i);a+=height;return r})
 q.innerHTML=`<svg viewBox="0 0 348 272" preserveAspectRatio="none" aria-hidden="true"><defs>${vals.map((_,i)=>`<linearGradient id="gf${i}"><stop offset="0%" stop-color="var(--accent-ink)" stop-opacity=".14"/><stop offset="100%" stop-color="var(--flow${i})" stop-opacity=".39"/></linearGradient>`).join('')}</defs>${ribbons.join('')}<rect x="2" y="36" width="6" height="200" rx="2" fill="var(--accent-ink)"/></svg>`
 $('.vf-key',frame).innerHTML=vals.map((n,i)=>`<button data-fn="${i}" style="--c:var(--flow${i})"><i></i><span>${title[i]}<b>${cash(n)}</b></span><small>${String(n/40000).replace('.',',')} %</small></button>`).join('')
 $('.vf-origin span',frame).textContent='Получено 1 сентября'
 $('.v-sub',frame).textContent='Дилноза · '+(final?'26 ноября, курс прерван':'19 ноября, третья процедура')
 focus(-1)
}
const go=b=>focus(active===+b.dataset.fn?-1:+b.dataset.fn)
G11.click(frame,'[data-fn]',go)
G11.click(frame,'[data-ribbon]',g=>{let n=+g.dataset.ribbon;focus(active===n?-1:n)})
$('figcaption button',frame).setAttribute('aria-label','К расчёту');$('figcaption button',frame).onclick=()=>{ledger.scrollIntoView({block:'center'});ledger.tabIndex=-1;ledger.focus({preventScroll:true})}
$$('[data-final]').forEach(b=>b.addEventListener('click',()=>{if(+b.dataset.final!==Number(final)){final=!!+b.dataset.final;render();G11.appear($('.vf-grid',frame),180,3)}}))
render()
})()
