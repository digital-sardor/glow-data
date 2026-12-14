import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {workspace,src} from './workspace.mjs'
import {inspect} from './analysis.mjs'
import {readings,changes} from './readings.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=f=>fs.readFileSync(f,'utf8')
const prev=JSON.parse(src.split('window.GD=')[1].split(';</script>')[0])
const data=inspect(prev)
let html=src.replace(/window.GD=\{[\s\S]*?;<\/script>/,()=> 'window.GD='+JSON.stringify(data)+';</script>')
const swap=(a,b)=>{
 if(!html.includes(a))throw Error(a.slice(0,100))
 html=html.replaceAll(a,()=>b)
}
function block(id,fn){
 const start=html.indexOf('id="'+id+'" data-title'),end=html.indexOf('\n<section class="sec',start)
 if(start<1||end<0)throw Error(id)
 html=html.slice(0,start)+fn(html.slice(start,end))+html.slice(end)
}
const lead=(id,l)=>block(id,t=>t.replace(/<p class="lead">[\s\S]*?<\/p>/,()=>'<p class="lead">'+l+'</p>'))
swap('издание 11','издание 12');swap('Издание 11','Издание 12')
swap('glow-data-v11.css','glow-data-v12.css');swap('docs/brand/edition-11/','docs/brand/edition-12/')
swap('Сравнить 10 и 11','Сравнить 11 и 12')
swap('glow11-','glow12-');swap('gd-v11-','gd-v12-')

swap('К приёму<svg class="i " aria-hidden="true"><use href="#i-arrow-right"/></svg></a></div></div></section>','Кабинет<svg class="i " aria-hidden="true"><use href="#i-arrow-right"/></svg></a></div></div></section>')
swap('href="#practice" class="x-link">Кабинет','href="workspace.html" class="x-link">Кабинет')
swap('<div class="progress" aria-hidden="true"><i id="progress-bar">','<a class="link12" href="workspace.html">Кабинет ↗</a><div class="progress" aria-hidden="true"><i id="progress-bar">')
block('versions',s=>s.replace('<div class="ver cur">','<div class="ver cur"><b>12</b><h4>Рабочий кабинет · на рассмотрении</h4><p>Общая модель дня, компактная сетка, новые правила выбора диаграмм и сверка данных.</p></div><div class="ver">'))
lead('practice','Один кабинет на весь день 19 ноября. Изменения в учебной записи отражаются в расписании, карте, финансах и складе. Отдельное упражнение с потерей связи находится ниже.')
lead('charts','У каждого графика есть вопрос и проверяемый ответ. Откройте «Числа» для точных значений. Ноябрь ограничен 23-м числом. Полный учебный кабинет отдельно показывает утро 19-го.')
lead('charts-compare','Внутри месяца сравниваем суммы в одинаковых единицах. Чтобы сопоставить октябрь с ноябрём, берём первые 23 дня каждого месяца.')
lead('charts-progress','При оценке доли важен знаменатель. Сравнения по методам оплаты, шагам курса и повторным визитам отвечают на разные вопросы.')
lead('charts-stock','Слева видно, сколько денег осталось в препаратах. Справа — в каком порядке проверять партии по срокам. Обе карточки открывают детализацию по нажатию.')
lead('charts-time','Будущие дни и месяцы без наблюдений не равны нулю. Для небольших групп показываем число людей вместе с долей.')
lead('chart-rules','Из 31 карточки выбираем подходящие для конкретного решения. Основные отвечают на ежедневные вопросы, сверочные объясняют сумму, исследовательские требуют достаточных данных.')
lead('buttons','Один главный шаг в каждой задаче. Сравните подтверждение, ожидание, обрыв связи и повтор. Второстепенные действия занимают меньше места.')
lead('tables','Операции за 1–23 ноября. Итог над таблицей зависит от выбора. Внизу остаётся итог по всему фильтру, независимо от страницы.')
lead('kpi','Сравнение за одинаковые дни месяца. В деталях — точная сумма, динамика и состав. Авансы и долги измеряются на дату.')
lead('handoff','Кандидат 12. Основные положения для переноса собраны в HANDOFF.md рядом с книгой. До решения владельца рабочее приложение остаётся без изменений.')
block('practice',s=>s.replace('</header>',`</header><div class="p12-appbar"><a class="p12-launch" href="workspace.html">Открыть кабинет целиком ↗</a><button type="button" data-load12>Запустить здесь</button></div><div id="preview12"></div><div class="sub"><h3>Проверка обрыва связи</h3><p>Независимый пример. Этот черновик не влияет на кабинет выше.</p></div>`))
block('screens-list',s=>s.replace('</header>','</header><a class="p12-launch" href="workspace.html">Перейти к связанным экранам ↗</a>'))
for(let [id,route] of Object.entries({'screen-today':'day','screen-visit':'visit/v-0003','screen-client':'client/c-01','screen-close':'close/v-0003','screen-finance':'money','stock-area':'stock','analytics-area':'reports','clients-area':'clients'})){
 block(id,s=>s.replace('</header>',`</header><div class="p12-appbar"><a href="workspace.html#${route}">Открыть в учебном кабинете ↗</a><small>В книге — отдельные состояния. Кабинет — 19 ноября, с общей историей действий.</small></div>`))
}
block('directions',s=>s.replace('Что посмотреть сначала','Рабочие сценарии').replace('<div class="x-path">','<div class="x-path"><a class="x-link" href="workspace.html">Кабинет ↗</a><a class="x-link" href="#chart-rules">Разбор инфографики</a>'))
swap('Разницы нет','Различие не доказано')
swap('В ноябрь 38 визитов у 31 клиента','За 1–23 ноября 38 визитов у 31 клиента')
swap('Пять услуг в выборке · млн сум','1–23 ноября и 1–23 октября · сум')
swap('const f = frame(host, 280, 220), ms = GD.months.slice(-6)','const f = frame(host, 224, 196), ms = GD.months.slice(-6)')
swap('const f = frame(host, 300, 230);','const f = frame(host, 224, 182);')
swap('const f = frame(host, 300, 250), m =','const f = frame(host, 235, 212), m =')
swap('const f = frame(host, 290, 230), ms =','const f = frame(host, 226, 200), ms =')
swap('function frame(host, hDesk = 280, hMob = 220)','function frame(host, hDesk = 224, hMob = 190)')
swap('const f = frame(host, 280, 220), cs =','const f = frame(host, 224, 190), cs =')
swap('const f = frame(host, 300, 240), cl = GD.clients;', 'const f = frame(host, 245, 205), cl = GD.clients.filter(c=>c.visits>0);')
swap('GD.clients.map(c=>[c.name,c.visits,c.revenue,c.balance])','GD.clients.filter(c=>c.visits>0).map(c=>[c.name,c.visits,c.revenue,c.balance])')
swap('R.hgrouped = (host) => {','R.hgrouped = (host) => {if(window.P12?.renderChange)return window.P12.renderChange(host);')
swap('const defs=[\n [\'Поступило за период\'','const defs=[\n [\'Поступило за период\'')
swap("rows('Услуга|Ноябрь|Октябрь|Разница'", "rows('Услуга|1–23 ноября|1–23 октября|Разница, сум'")
swap("rows('Месяц|Нижняя, %|Средняя, %|Верхняя, %',A.tiers.map((s,i)=>[month(M[i]),s.cheap,s.mid,s.high]))", "rows('Месяц|До 350 000|До 800 000, свыше 350 000|Свыше 800 000|Всего',A.tiers.map((s,i)=>[month(M[i]),...s.counts,M[i].visits]))")
swap("rows('Месяц|Размер|Старт|+1|+2|+3|+4|+5',x.cohorts.map(r=>[r.label,r.size,...Array.from({length:6},(_,i)=>r.cells[i]==null?'—':r.cells[i]+' %')]))","rows('Месяц|Размер|Старт|+1|+2|+3|+4|+5',x.cohorts.map(r=>[r.label,r.size,...Array.from({length:6},(_,i)=>r.cells[i]==null?'—':r.counts[i]+' из '+r.size+' · '+r.cells[i]+' %')]))")
swap('const totals=defs.map(x=>x[3].body.length)','window.P12.tables=defs.map(x=>x[3]);const totals=defs.map(x=>x[3].body.length)')
swap("const value=mode?cash(now.cash):v","const value=mode?cash(now.cash):v;if(window.P12.answer)return window.P12.answer(c,n)")
swap('const top=GD.clients.slice().sort','const top=GD.clients.filter(c=>c.visits).sort')
swap("const band = (f.w - f.m.l - f.m.r) / ms.length, bw = Math.min(34, band * 0.62)","const band = (f.w - f.m.l - f.m.r) / ms.length, bw = Math.min(42, band * 0.56)")


swap('const src = GD.services.cur, top = src.rows.slice(0, 5), rest = src.rows.slice(5);','const src = GD.services.cur, top = src.rows.slice(0, 5), rest = src.rows.slice(5);')
swap('const size = 220, r = 88, sw = 21','const size = 210, r = 83, sw = 21')
swap('const f = frame(host, 240, 200), n = values.length;','const f = frame(host, 204, 184), n = values.length;')

swap("new ResizeObserver(adjust).observe(slots);adjust()", "new ResizeObserver(()=>requestAnimationFrame(adjust)).observe(slots);adjust()")
const mock=read('../../../web/app/ui-kit/admin/data.ts')
const owner=mock.split('const RAW:')[1].split(' = [')[1].split('];')[0].trim().split('\n').map((s,i)=>{
 const [,name,city,,age,silent,tier,status,,visits]=JSON.parse(s.trim().replace(/,$/,''))
 return {id:i+1,name,city,age,silent,tier,status,visits}
})
if(owner.length!==37)throw Error('Изменился источник панели')
lead('operator','Срез сервиса на 24 ноября. Демо-данные панели владельца отделены от учёта кабинета. Откройте показатель и выберите кабинет для сверки активности.')
const files=JSON.parse(html.match(/window.xFiles=(\{.*?\});\s*\n/)[1])
const css=files.css[2].replace('--pad-screen: 16px','--pad-screen: 16px')+'\n'+read('compact.css').split('/* rules */')[0]
files.css=['glow-data-v12.css','text/css',css]
html=html.replace(/window.xFiles=(\{.*?\});\s*\n/,()=> 'window.xFiles='+JSON.stringify(files)+';\n')
swap('</head>',`<style>${read('compact.css')}</style><script>window.P12={owner:${JSON.stringify(owner)},spec:${JSON.stringify(readings)}};</script></head>`)
swap('</body>',`<script id="app-source" type="application/octet-stream">${Buffer.from(workspace).toString('base64')}</script><script>${read('compact.js')}\n;${read('owner.js')}</script></body>`)
fs.writeFileSync('brandbook-glow-data-v12.html',html)
fs.writeFileSync('glow-data-v12.css',css)
const names=readings.map(([q,answer,desc,tier,why],i)=>`| [${i+1}](brandbook-glow-data-v12.html#v-plot-${i}) | ${q} | ${answer}. ${desc} | ${tier} | ${changes[i]||why} |`)
fs.writeFileSync('GRAPHICS.md',`# 31 проверка инфографики Glow Data

Срез книги — 23 ноября 2026 года. Отдельный кабинет открывается 19 ноября до третьего визита Дилнозы. Ответы ниже относятся к книге. Измерена согласованность с учебными операциями. Понимание графиков живыми пользователями ещё не измерялось.

| Карточка | Вопрос | Ответ | Где применять | Зачем изменена |
|---|---|---|---|---|
${names.join('\n')}

## Отдельно о распределении аванса

[После третьего визита и после возврата](brandbook-glow-data-v12.html#course-ledger). Знаменатель 4 000 000 сум. Сначала 1 700 000 после препаратов, 1 300 000 затрат и 1 000 000 аванса. После пересчёта — 2 300 000, 1 300 000 и 400 000 возврата. Вторая дата, 26 ноября, входит только в отдельный контрольный пример.
`)
