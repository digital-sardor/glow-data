import {neutral,updateHtml} from './white.mjs'
// Вход — снимок издания 10. Ничего не меняем в предыдущих изданиях.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {aggregate} from '../../demo-data/aggregate.mjs'
process.chdir(path.dirname(fileURLToPath(import.meta.url)))
const read=f=>fs.readFileSync(f,'utf8')
const orig=read('../edition-10/brandbook-glow-data-v10.html')
let html=orig
const swap=(a,b)=>{
 if(!html.includes(a))throw Error('Исходник изменился: '+a.slice(0,110))
 html=html.replaceAll(a,()=>b)
}
const patch=(a,b)=>{let s=html.replace(a,()=>b);if(s===html)throw Error(String(a));html=s}
const block=(id,cb)=>{
 const q=html.indexOf('id="'+id+'" data-title='),end=html.indexOf('</section>',q)
 if(q<0)throw Error(id)
 html=html.slice(0,q)+cb(html.slice(q,end))+html.slice(end)
}
const cab=JSON.parse(read('../../demo-data/demo-cabinet.json'))
const matched=structuredClone(cab)
for(const k of ['visits','payments','accruals'])matched[k]=matched[k].filter(x=>!x.date.startsWith('2026-10-')||x.date<='2026-10-23')
const equal=aggregate(matched),oct=equal.services.prev?.rows
const prev=Object.fromEntries(cab.services.map(s=>[s.id,0]))
for(const a of cab.accruals.filter(x=>x.date>='2026-10-01'&&x.date<='2026-10-23')){
 const id=a.serviceId||cab.visits.find(v=>v.id===a.visitId)?.serviceId
 if(id)prev[id]=(prev[id]||0)+a.amount
}
if(Object.values(prev).reduce((a,b)=>a+b,0)!==33500000)throw Error('Расходится октябрь')
const data=JSON.parse(orig.split('window.GD=')[1].split(';</script>')[0])
data.x.svcCompare.forEach(s=>s.prev=prev[s.id])
data.x.days=data.x.days.filter(x=>x.date<=cab.meta.today)
const matchedFull={...data.matched.at(-1),...data.months.at(-1)}
const asOf=cab.meta.today
const before=aggregate({...cab,meta:{...cab.meta,today:cab.meta.scenarioDay}})
data.demoDay=before.today
data.g11={asOf,byService:prev,cutoff:+asOf.slice(-2),matched:data.matched}
patch(/window.GD=\{[\s\S]+?;<\/script>/,'window.GD='+JSON.stringify(data)+';</script>')
swap('издание 10','издание 11');swap('Издание 10','Издание 11')
swap('gd-v10-','gd-v11-');swap('glow10-','glow11-')
swap('Сравнить 09 и 10','Сравнить 10 и 11')
swap('glow-data-v10.css','glow-data-v11.css')
swap('docs/brand/edition-10/','docs/brand/edition-11/')
block('versions',s=>s.replace('<div class="ver cur">','<div class="ver cur"><b>11</b><h4>Рабочие образцы · кандидат</h4><p>12 декабря. Пересобраны состояния, ввод, правила, графики, таблицы и обратная связь. Шрифты сохранены. Для оценки открывайте сравнение с № 10.</p></div><div class="ver">'))
const lead=(id,text)=>block(id,s=>s.replace(/<p class="lead">[^<]*<\/p>/,'<p class="lead">'+text+'</p>'))
lead('buttons','В каждой задаче есть один следующий шаг. В примере можно проверить ожидание, отказ и повтор. Подпись кнопки меняется на месте.')
lead('fields','Имя и телефон проверяем после ввода. Остатки в сумах пересчитываем сразу. У платежа и возврата разные условия, поэтому у каждого поля своя подсказка.')
lead('details','Метка отвечает на вопрос о состоянии. У выбранного фильтра есть отметка, у ошибки — действие, у числа — единица и понятная подпись.')
lead('states','Сравните один элемент сразу в двух темах. Чтобы увидеть отдельную стадию, выберите её в строке состояний. Прочерк означает, что пример неприменим.')
lead('reference','В каждой строке есть переход к образцу и проверка поведения. Названия в коде и статус реализации перенесены из справочника № 10. Это не отчёт о текущем сайте.')
lead('charts','Десять примеров для ежедневной работы. В каждой карточке можно проверить числа и развернуть график. Данные кабинета заканчиваются 23 ноября. Визиты и остатки привязаны к указанной дате.')
lead('motion','Нажмите на образец или запустите показ. Частые действия и клавиатура дают ответ сразу. Движение показывает, откуда открылся слой, куда вернуться и что именно изменилось.')
lead('layout-rules','Проверьте расположение на реальных примерах. Если места мало, сначала переносятся пояснения. Кнопка, сумма и её единица остаются доступными.')
lead('a11y','Для каждого действия нужны имя, видимый фокус и доступ с клавиатуры. Проверяйте также контраст, размер при увеличении и порядок переходов. Ниже — критерии приёмки.')
lead('review','Пройдите проверки компонентов и данных. Отметки сохраняются только в этом браузере. Для сброса используйте кнопку под списком.')
lead('analytics-area','Сначала виден результат, затем ряд данных и ограничения сравнения. Ноябрь содержит 23 дня. При недостатке наблюдений вывод о закономерности откладываем.')
lead('operator','Три пустых состояния панели владельца. При смене раздела сохраняем контекст и показываем, какие данные появятся здесь. Фотографии и личные записи клиента закрыты.')
lead('handoff','Издание 11 — локальный образец для проверки. Исходные шрифты Onest и Cormorant Garamond сохранены. Перенос в приложение требует отдельного решения Сардора.')
block('motion',s=>s.split('</header>')[0]+'</header><div id="motion-lab"></div>')
block('buttons',s=>s.replace(/<div class="stage">[\s\S]*?<div class="sub">/,'<div id="button-lab"></div><div class="sub">').replace('32 px','36 px').replace('40 px','44 px').replace('12 px · 650','13 px · 600').replace('13 px · 650','14 px · 600').replace('15 px · 650','15 px · 600').replace('малые кнопки на телефоне получают невидимое поле','на сенсорном экране высота малой кнопки увеличивается'))
block('fields',s=>s.replace(/<div class="stage">[\s\S]*?<hr class="dash"/,'<div id="field-lab"></div><div class="stage v-checks"><hr hidden class="dash"').replace('Сохраняется сама, когда вы уходите с поля','Пример заметки. Текст остаётся здесь до перезагрузки.'))
block('depth',s=>s.replace(/<p class="lead">[^<]+/,'<p class="lead">Постоянные области отделены тонкой линией. Тень оставляем меню, листам и окнам, где важно понять, какой слой активен.'))
block('chart-rules',s=>s.replace('Что общего у всех графиков, каким видом на какой вопрос отвечать и как график ведёт себя на телефоне.','Выбирайте график по вопросу. Сравнение требует общей шкалы и одинакового периода. Состав требует явной базы. Все значения доступны без наведения.'))
block('photos',s=>s.replace(/<p class="lead">[^<]+/,'<p class="lead">Сравнение начинается строго посередине. Перетащите разделитель или двигайте его стрелками. Увеличение и просмотр снимков используют нейтральную подложку.'))
block('laws',s=>s.replace('График рисуется слева направо один раз.','При смене показателя цифры обновляются сразу.').replace('Семь правил, по которым решается любой спорный экран. Если решение нарушает правило — оно неверное, как бы красиво ни выглядело.','Каждое правило можно проверить на рабочем примере. При конфликте приоритет у точности данных и сохранности черновика.'))
block('directions',s=>s.replace(/Предложение от 12 декабря[^<]+/,'Основной вариант — гранат. Бургунди сохранён для сравнения. В архиве 09 оставлены исторические образцы и снимки.'))
// Исправления на уровне поведения, до установки обработчиков.
swap("if (e.key === 'Escape') openRail(false);","if (e.key === 'Escape' && rail.classList.contains('open') && !document.querySelector('dialog[open]')) openRail(false);")
swap("if (innerWidth > 900) return;\n    rail.classList","if (innerWidth > 900 || (!v && !rail.classList.contains('open'))) return;\n    rail.classList")
swap("if (e.key === '/' && !/input|textarea|select/i.test", "if (e.key === '/' && !document.querySelector('dialog[open]') && !/input|textarea|select/i.test")
swap("behavior: Math.abs(y - scrollY) < 2200 && !reduce.matches ? 'smooth' : 'auto'","behavior:'auto'")
swap("const end = () => {\n      if (!drag) return; drag = false; sheet.classList.remove('dragging');", "const end = (event) => {\n      if (!drag) return; drag=false; sheet.classList.remove('dragging'); if(event.type==='pointercancel'){sheet.style.transform='';return}")
swap('drag = true; y0 = lastY = e.clientY;',`if(!e.isPrimary || e.button!==0)return
      const offset=new DOMMatrixReadOnly(getComputedStyle(sheet).transform==='none'?undefined:getComputedStyle(sheet).transform).m42
      drag=true;lastY=e.clientY;y0=lastY-offset;sheet.style.transform='translateY('+offset+'px)';`)
swap("const sheet = $('.sheet', host), scrim = $('.sheet-scrim', host);","const sheet = $('.sheet', host), scrim = $('.sheet-scrim', host); host._sheet=sheet;")
patch(/    \/\/ подсказка движением: один раз при первом появлении[\s\S]*?GDK.observe\(ba\);/,"    ba.addEventListener('focus',()=>{timers.forEach(clearTimeout);ba.classList.remove('settle')})")
swap("pop.style.left = Math.min(Math.max(EDGE, r.right - w), vw - w - EDGE) + 'px';",`const left=Math.max(EDGE,Math.min(r.right-w,vw-w-EDGE));pop.style.left=left+'px';
    pop.style.transformOrigin=Math.min(w-12,Math.max(12,r.left+r.width/2-left))+'px '+(up?'100%':'0%');`)
swap("setTimeout(() => { delete res.dataset.busy; drawResult(); }, GDK.reduce.matches ? 0 : 420);","delete res.dataset.busy; drawResult();")
swap("const play = (host) => { host.classList.remove('drawn'); void host.offsetWidth; GDK.soon(() => host.classList.add('drawn')); };","const play = (host) => {host.classList.add('drawn');window.G11?.appear(host,160)};")
swap("if (reduce.matches || document.documentElement.classList.contains('shot')) return done();","if(anim){anim.onfinish=null;anim.cancel();anim=null} if (window.G11.still()) return done();")
swap("if (!reduce.matches && !document.documentElement.classList.contains('shot')) {","if (!window.G11.still()) {")
swap("        detail.animate([{ clipPath:", "        anim=detail.animate([{ clipPath:")
patch(/const run = \(\) => GDK\.count\(el, to,.*?;/,"const run = () => {el.textContent=(el.hasAttribute('data-sign')&&to>0?'+':'')+fmt(to)};")
swap("const timer = o.sticky ? 0 : setTimeout(close, o.ms || 4000);",`let timer;const pause=()=>clearTimeout(timer),resume=()=>{pause();if(!o.sticky&&!t.matches(':hover,:focus-within'))timer=setTimeout(close,o.ms||4000)}
    t.onpointerenter=pause;t.onpointerleave=resume;t.onfocusin=pause;t.onfocusout=()=>setTimeout(resume,0);resume();`)
swap("!x.dataset.sticky && !x.classList.contains('leave')","!x.dataset.sticky && !x.matches(':focus-within,:hover') && !x.classList.contains('leave')")
swap("const set = (i, e) => { cur = i; onIndex(i, e); };","const set = (i, e) => { cur=i;onIndex(i,e);host.setAttribute('aria-valuenow',i+1);host.setAttribute('aria-valuetext',document.querySelector('#tip').innerText.replace(/\\\\s+/g,' ')) };")
swap("host.onkeydown = (e) => {\n      if (e.key === 'ArrowRight'",`host.setAttribute('role','slider');host.setAttribute('aria-label',host.closest('figure')?.querySelector('h4')?.textContent||'Точки графика');host.setAttribute('aria-valuemin','1');host.setAttribute('aria-valuemax',n);host.setAttribute('aria-valuenow',1);
    host.onkeydown = (e) => {
      if (['Home','End'].includes(e.key)){e.preventDefault();set(e.key==='Home'?0:n-1,null);return}
      if (e.key === 'ArrowRight'`)
swap("tbody.classList.toggle('anim', animate);","tbody.classList.remove('anim');")
swap("const selRows = all.filter((o) => st.sel.has(o.id));",`const selRows = all.filter((o) => st.sel.has(o.id));
      if(window.G11?.opTotals)window.G11.opTotals(root,rows,selRows);`)
swap("if (t.closest('[data-act=\"reverse\"]')) return GDK.toast('Обратная запись создана. Исходная осталась в журнале.',","if (t.closest('[data-act=\"reverse\"]')) return window.G11.reverse(t,")
patch(/    const rr = e\.target\.closest\('\[data-refetch-run\]'\);[\s\S]*?    const sys =/,"    const sys =")
swap("if (e.target.closest('[data-retry-banner]')) GDK.toast('Связь есть, данные обновлены', { icon: 'success' });","if (e.target.closest('[data-retry-banner]')) window.G11.retry(e.target.closest('[data-retry-banner]'));")
swap("t.className = 'toast enter';","t.className = 'toast enter';t.setAttribute('role','status');")
swap("duration: 380, easing: 'cubic-bezier(0.22,1,0.36,1)'","duration: 220, easing: 'cubic-bezier(.23,1,.32,1)'")
swap("duration: 240, easing: 'cubic-bezier(0.22,1,0.36,1)'","duration: 160, easing: 'cubic-bezier(.23,1,.32,1)'")
swap("tabs.style.setProperty('--w', on.offsetWidth + 'px');","tabs.style.setProperty('--w', on.offsetWidth + 'px');tabs.style.setProperty('--slider-w',on.offsetWidth);")
swap("const ms = GD.months, c = ms.at(-1), prev3 = ms.slice(-4, -1);","const ms=GD.matched,c={...ms.at(-1),full:'Ноябрь'},prev3=ms.slice(-4,-1);")
swap("const ms = GD.months, rev = ms.map((m) => m.revenue), vis = X.counts.map((c) => c.visits), cash = ms.map((m) => m.cash);","const ms = GD.matched, rev=ms.map(m=>m.revenue),vis=ms.map(c=>c.visits),cash=ms.map(m=>m.cash);")
swap("fill: 'var(--bad-soft)' }, pat); el('rect', { width: 3, height: 6, fill: 'var(--bad)'","fill: 'var(--surface-2)' }, pat); el('rect', { width: 3, height: 6, fill: 'var(--s-other)'")
swap("Math.max(6, sc.y(-m.refunds) - sc.y(0) - 2)","Math.max(1,sc.y(-m.refunds)-sc.y(0))")
swap("const y0 = sc.y(0) + 2, hh","const y0 = sc.y(0), hh")
swap("const size = 220, r = 84, sw = 26","const size = 220, r = 88, sw = 21")
swap("if(window.G11?.opTotals)window.G11.opTotals(root,rows,selRows);","")
swap("if (root.dataset.forced !== '1') root.dataset.state","window.G11?.opTotals?.(root,rows,selRows);if (root.dataset.forced !== '1') root.dataset.state")
patch(/      bulk\.innerHTML = sel\.length[^\n]+/,"      if(!sel.length)bulk.innerHTML='';else bulk.innerHTML='<button type=button class=btn data-clear>Снять выбор</button>'; window.G11.opTotals(root,view(),sel);")
patch(/if \(!wide\(C\)\) \{ GDK\.toast\([^\n]+/,"if (!wide(C)) return window.G11.previewClient(GD.clients.find(row=>row.id===id)||c);")
swap("GDK.toast('Второе нажатие открывает карточку клиента')","window.G11.previewClient(GD.clients.find(c=>c.id===r.dataset.cId))")
patch(/if \(!wide\(S\)\) \{ GDK\.toast\([^\n]+/,"if (!wide(S))return window.G11.stockCard(p);")
swap("GDK.toast('Приход открывается окном на ноутбуке и листом на телефоне');","window.G11.receive();")
patch(/st\.addEventListener\('click',function\(e\)\{var b=e\.target\.closest\('\[data-copy\]'\).*?\}\)\}\)\(\);/,"})();")
patch(/GDK\.toast\(`\$\{b\.textContent\.replace\('Enter', ''\)\}.*?closeMenu\(\);/,"closeMenu();if(b.textContent.includes('карту'))G11.previewClient(GD.clients.find(c=>c.id===r.id));else G11.book();")

swap("Въезд снизу 12 px и проявление за 240 мс, уход — 160 мс. При «уменьшить движение» — только проявление","Вход снизу за 400 мс, уход за 160 мс. Для клавиатуры и уменьшения движения сразу показываем итог.")
swap('data-chart="line" role="img"', 'data-chart="line" role="group"')
swap('Нажмите на знак — имя скопируется','Введите имя или нажмите знак, чтобы скопировать его код')

swap("if (v) { opener = document.activeElement; const f =", "if (v) { opener = host.querySelector('[data-sheet-open]') || document.activeElement; const f =")

swap('28 px · 700, табличные цифры','20–30 px · 620, табличные цифры')
swap('31 клиентов','31 клиент')

swap('Высота 56 px плюс нижняя безопасная зона. Подпись 11 px · 650. Панель плотная: поверхность на 97 %, размытие 24 px и мягкая тень сверху — текст под ней не просвечивает. Пока на телефоне открыта клавиатура, панель прячется.','Высота от 60 px плюс безопасная зона. Подпись 11 px. Фон непрозрачный, без размытия. При открытой клавиатуре в приложении панель следует скрывать.')
swap('Нажмите на запись Дилнозы, чтобы перейти к приёму. На ноутбуке она переезжает в шапку и получает подсказку клавиши N.','Откройте запись Дилнозы. Завершённые визиты собраны в отдельную строку. Для соседних дней доступно число записей.')
swap('Листать книгу','Компоненты');swap('<a href="#directions" class="x-link">Компоненты','<a href="#buttons" class="x-link">Компоненты')
swap('Прошлые издания хранятся рядом.','Оригиналы изданий 09 и 10 сохранены отдельно.')

const styles=['system','motion','components','charts','workflows'].map(n=>read(n+'.css')).join('\n')
html=updateHtml(html)
const scripts=['controls','charts','workflows','scenarios','flow','registry'].map(n=>read(n+'.js')).join('\n;\n')
swap('</head>','<style>'+styles+'</style><script>'+read('init.js')+'</script></head>')
swap('</body>','<script>'+scripts+'</script></body>')
const css=neutral(read('../edition-10/glow-data-v10.css'))+'\n'+read('system.css').split('/* surfaces */')[0]
patch(/window.xFiles=\{"css":\["glow-data-v11.css","text\/css",.*?\],"fonts":/,'window.xFiles={"css":'+JSON.stringify(['glow-data-v11.css','text/css',css])+',"fonts":')
fs.writeFileSync('brandbook-glow-data-v11.html',html)
fs.writeFileSync('glow-data-v11.css',css)
console.log('Издание 11',Buffer.byteLength(html),'байт')
