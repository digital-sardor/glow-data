import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
const base=path.dirname(fileURLToPath(import.meta.url)),dir=path.resolve(process.argv[2]||'/tmp/glow-review')
const facet=fs.readFileSync(path.join(base,'../facet/brandbook-facet-v1.html'),'utf8')
const fonts=facet.match(/@font-face\{.*?\}/g).join('\n')
const media={}
const scenes=['today','visit','close','client','finance','cover']
for(let c of ['old','garnet','burgundy'])for(let m of ['light','dark'])for(let s of scenes)for(let d of (s==='cover'?['']:['-phone','-laptop'])){
 let k=c+'-'+m+'-'+s+d,file=path.join(dir,k+'.webp')
 if(s==='cover')execFileSync('cwebp',['-quiet','-q','91',path.join(dir,k+'.png'),'-o',file])
 media[k]='data:image/webp;base64,'+fs.readFileSync(file).toString('base64')
}
const panels=[
['Сегодня','Кого принять сейчас?','Две закрытые записи занимают первые строки. Текущий визит идёт третьим.','Завершённые визиты свёрнуты в одну строку. Дилноза открывает список, а ниже на телефоне видны итоги дня.','Чтобы перечитать утреннюю запись, теперь нужно раскрыть группу. В № 09 она видна сразу.'],
['Перед приёмом','Сколько осталось перед процедурой?','Из 4 000 000 сум списано 2 000 000. При этом на экране осталось только 1 000 000.','До процедуры — 2 000 000 сум. Отдельная строка показывает, что после неё останется 1 000 000. Две заполненные грани означают два визита.','В № 09 полоса занимала меньше места. В № 10 рядом с графикой нужны подписи, иначе шкалу можно принять за измерение.'],
['Закрытие','Что изменится после нажатия?','В поле расхода можно было сменить число, но остаток партии и итоговый чек оставались прежними. Полученная сумма не меняла остаток.','Сразу видны 4 из 5 шприцев и затраты 500 000 сум. При смене количества меняются затраты, при доплате — аванс. Оплату за процедуру берём из аванса автоматически.','Убран переключатель ручного списания. Это предложение для случая с полностью оплаченным курсом. Его нельзя без проверки переносить на все способы оплаты.'],
['Клиент','Когда написать Дилнозе?','На телефоне история доступна сразу, но напоминание о четвёртой процедуре ниже края. Вкладки меняли только выделение в макете.','Прогресс, остаток аванса и «Написать 10 декабря» стоят перед историей. Вкладки раскрывают разные материалы по клиентке.','Для просмотра старых визитов нужно прокрутить дальше. На ноутбуке краткая сводка частично повторяет правую колонку.'],
['Финансы','Почему изменилась выручка?','Месяц назван закрытым. Выручку за 1–23 ноября в 36 450 000 сум сравнили с октябрём целиком. Получилось −24 %.','За 1–23 ноября выручка 36 450 000 сум, за 1–23 октября — 33 500 000. Разница +2 950 000 сум. На графике обе линии заканчиваются 23-го.','В № 09 у каждой плитки был мини-график. В № 10 на этом экране динамику показывает один общий график. Подробные примеры остаются в разделе «Данные».'],
['Обложка','Какое первое впечатление?','Плотный набор Manrope и коллаж из элементов сразу объясняют, что делает кабинет.','Логотип и стеклянный лепесток задают образ бренда. Из обложки есть путь к учебному визиту. Выбор акцента отделён от смены темы.','№ 09 знакомит с функциями быстрее. № 10 делает ставку на узнаваемость. Какая обложка работает лучше, решит просмотр владельца.']]
const options=(key,values)=>`<div role="group" aria-label="${key}">${values.map(([v,l])=>`<button data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`
const html=`<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Glow Data · Сравнение 09 и 10</title><style>${fonts}
*{box-sizing:border-box}body{margin:0;background:#faf6f1;color:#301d22;--muted:#655255;--line:#ddcfca;--accent:#77162f;--on:#fff8ee;--paper:#fffcf8;--well:#efe7e0;font:430 16px/1.5 Onest,sans-serif;font-variant-numeric:tabular-nums;letter-spacing:-.012em}
body.dark{background:#1b1216;color:#fff3e9;--paper:#291e24;--muted:#d5c2c4;--line:#543d47;--accent:#ffbdc0;--on:#3b101f;--well:#30242b}
body.wine:not(.dark){background:#faf6f9;--accent:#50152f;--well:#efe5eb}
body.dark.wine{background:#140e15;--accent:#e6accd;--well:#31212f}
main,header{width:92%;max-width:1510px;margin:auto}
header,.between,nav,.pair,footer{display:flex;align-items:center;justify-content:space-between;gap:20px}header{height:74px;border-bottom:1px solid var(--line)}
header b{font:600 29px "Cormorant Garamond";letter-spacing:-.04em;color:var(--accent)}a{color:var(--accent);text-underline-offset:4px;font-weight:520;font-size:14px}
h1,h2{font:550 clamp(42px,4.6vw,76px)/1.02 "Cormorant Garamond";letter-spacing:-.035em;margin:28px 0}h2{font-size:38px}
button{font:540 14px/1.25 Onest;color:inherit;cursor:pointer;min-height:44px;border:0;background:transparent;border-radius:10px;padding:10px 14px}
button[aria-pressed=true]{background:var(--accent);color:var(--on)}
button:hover{box-shadow:inset 0 0 0 1px var(--accent)}button:focus-visible,a:focus-visible{outline:2px solid var(--accent);outline-offset:3px}
[role=group]{display:flex;align-items:center;gap:2px;flex-wrap:wrap}
nav{margin-bottom:16px;flex-wrap:wrap;gap:12px}nav>div{padding:4px;background:var(--well);border-radius:14px}.between{flex-wrap:wrap}
#scene{border-block:1px solid var(--line);padding:8px 0}
#stage{display:grid;grid-template-columns:310px minmax(0,1fr);gap:40px;margin:26px 0 48px;align-items:start}
article{position:sticky;top:20px}p{color:var(--muted);margin:8px 0 24px;text-wrap:pretty}h3{font-size:17px;margin:0;letter-spacing:-.02em}
.pair{align-items:start;justify-content:space-evenly;gap:22px}
figure{margin:0;flex:1;max-width:440px;min-width:0}
.large #stage{display:flex;flex-direction:column-reverse}.large article{display:grid;grid-template-columns:repeat(3,1fr);gap:32px;position:static}.large .pair{width:100%}.large figure{max-width:none}
figcaption{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;font-weight:580;font-size:16px}figcaption span{font-weight:440;color:var(--muted);font-size:13px}
img{display:block;width:100%;height:auto}.open{padding:0;width:100%;overflow:hidden;box-shadow:0 0 0 1px var(--line),0 12px 30px #3418260c;cursor:zoom-in;border-radius:16px}
body:not(.large) .open{border-radius:10% / 5%}
#stats{display:grid;grid-template-columns:repeat(4,1fr);border-block:1px solid var(--line);padding:30px 0;gap:20px}#stats strong{display:block;font:550 36px Onest;letter-spacing:-.04em}
footer{padding:20px 0 54px}dialog{border:0;padding:0;border-radius:12px;max-width:96vw;max-height:96dvh;background:var(--paper);color:inherit}dialog::backdrop{background:#130a10cb}dialog .between{position:sticky;top:0;background:var(--paper);padding:4px 14px}dialog img{width:auto;min-width:min(440px,88vw)}dialog.free img{min-width:min(1200px,90vw)}
#toggle{display:none}.fine{font-size:14px;margin:20px 0;max-width:88ch}
@media(max-width:1100px){#stage{display:flex;flex-direction:column-reverse;gap:24px}.pair{width:100%}article{display:grid;grid-template-columns:repeat(3,1fr);gap:20px;position:static}header{height:62px}}
@media(max-width:760px){header b{font-size:24px}header a{font-size:13px}h1{margin:22px 0 18px;font-size:42px}button{padding:8px 10px;font-size:13px}nav{gap:8px}nav>div{padding:2px}
#scene>div{flex-wrap:nowrap;overflow-x:auto;white-space:nowrap}#scene{display:block}#toggle{display:flex;justify-content:center;margin-top:10px}
figure{display:none}body.before figure:first-child,body:not(.before) figure:last-child{display:block}
article,.large article{display:block}#stage{margin-top:16px}#stats{grid-template-columns:1fr 1fr;font-size:14px}#stats strong{font-size:30px}.open{width:100%}footer{flex-wrap:wrap}}
#options{display:none}
@media(max-width:760px){
 #options{display:flex;align-items:center;order:1;gap:5px;padding:6px;font-size:13px;color:var(--accent)}#options:after{content:"+"}#options[aria-expanded=true]:after{content:"−"}
 nav>div[role=group]:not(:first-of-type){order:2}
 nav:not(.expanded)>div[role=group]:not(:first-of-type){display:none!important}
 h1{font-size:32px;letter-spacing:-.025em;line-height:1.04;margin:16px 0;text-wrap:balance}
 #scene>div{display:grid;grid-template-columns:repeat(3,1fr);gap:0;white-space:normal}
 #scene button{padding:4px 2px;font-size:13px;min-height:44px}
 #scene{padding:4px 0}nav{margin-bottom:8px}
 #stage{margin-top:6px}
 #toggle{position:sticky;top:0;margin:0 -4vw;padding:6px 0;z-index:2;background:var(--paper);border-bottom:1px solid var(--line)}
 #toggle button{padding:10px 15px}
 figcaption{display:none}
 .pair{padding-top:8px}
}
@media(max-width:360px){#scene button{font-size:12px}#options{padding:0 2px}nav>div button{padding:4px 8px}}
</style></head><body><header><b>Glow Data</b><a id="book" href="brandbook-glow-data-v10.html">Открыть издание 10 ↗</a></header>
<main><h1 id="question"></h1><nav><button id="options" aria-expanded="false">Настроить</button>${options('Сравнение',[['old','Издания'],['both','Палитры']])}${options('Палитра',[['garnet','Гранат'],['burgundy','Бургунди']])}${options('Свет',[['light','День'],['dark','Ночь']])}${options('Устройство',[['phone','Телефон'],['laptop','Ноутбук']])}</nav><div id="scene">${options('Экран',panels.map((x,i)=>[scenes[i],x[0]]))}</div><div id="toggle">${options('Сторона',[['left','09'],['right','10']])}</div>
<div id="stage"><article aria-live="polite"></article><div class="pair">${[0,1].map(()=>'<figure><figcaption></figcaption><button class="open"><img></button></figure>').join('')}</div></div>
<h2>Что сохранилось и что прибавилось</h2><div id="stats"><div><strong>57 → 66</strong>глав, включая архив 09</div><div><strong>2 → 4</strong>сочетания цвета и темы</div><div><strong>35 → 35</strong>строк в справочнике компонентов</div><div><strong>87 → 87</strong>пиктограмм в наборе</div></div>
<p class="fine">Сравниваются макеты в двух брендбуках. Для каждой пары использованы одни и те же ширины рамок, состояние «Данные» и учебные записи. Снимки телефона — 440 × 956, ноутбука — 1280 × 800, обложки — 1600 × 1000. Нажмите снимок для увеличения. Четыре архивные главы № 09 включены в число глав № 10. Измерений скорости работы косметолога не проводили.</p>
<footer><a href="../brandbook-glow-data-v9.html">Исходное издание 09</a><a href="brandbook-glow-data-v10.html#review">Проверить новый макет ↗</a></footer></main><dialog><div class="between"><strong></strong><button id="exit">Закрыть</button></div><img alt=""></dialog>
<script>
const images=${JSON.stringify(media)},panels=${JSON.stringify(panels)},scenes=${JSON.stringify(scenes)},$=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],dialog=$('dialog')
let state={'Сравнение':'old','Палитра':'garnet','Свет':'light','Устройство':'phone','Экран':'client','Сторона':'right'}
const qs=new URLSearchParams(location.search)
for(let b of all('[data-k]'))if(qs.get(b.dataset.k)===b.dataset.v)state[b.dataset.k]=b.dataset.v
function update(){
 const {'Сравнение':c,'Палитра':h,'Свет':m,'Устройство':d,'Экран':s,'Сторона':side}=state, both=c==='both', cover=s==='cover'
 const pair=both?['garnet','burgundy']:['old',h]
 document.body.className=[m,h==='burgundy'&&!both?'wine':'',side==='left'?'before':'',d==='laptop'||cover?'large':''].join(' ')
 let [label,title,...notes]=panels[scenes.indexOf(s)]
 $('#question').textContent=both?'Гранат или бургунди?':title
 if(both)notes=['Молочная бумага, тёплые чернила и спелый гранат. Основной вариант для дневной работы.','Более тёмный винный акцент на холодной бумаге. Вечером кнопка становится розово-лиловой.','Меняется цвет всех поверхностей. Данные, расположение, фотография и основные действия одинаковы.']
 $('article').innerHTML=notes.map((n,i)=>'<div><h3>'+(both?['Гранат','Бургунди','Как сравнивать']:['09 · Чистовик','10 · Грань света','Что учитывать'])[i]+'</h3><p>'+n+'</p></div>').join('')
 const names={old:'09 · Чистовик',garnet:'10 · Гранат',burgundy:'10 · Бургунди'}
 all('figure').forEach((f,i)=>{
 const name=names[pair[i]],img=f.querySelector('img')
 f.querySelector('figcaption').innerHTML=name+'<span>'+label+'</span>'
 img.src=images[pair[i]+'-'+m+'-'+s+(cover?'':'-'+d)];img.alt=name+' · '+label
 all('#toggle button')[i].textContent=name
 })
 for(let b of all('[data-k]'))b.setAttribute('aria-pressed',state[b.dataset.k]===b.dataset.v)
 $('[aria-label="Палитра"]').style.display=both?'none':'flex'
 $('[aria-label="Устройство"]').style.display=cover?'none':'flex'
 $('#book').href='brandbook-glow-data-v10.html?hue='+(both?pair[side==='left'?0:1]:h)+'&theme='+m+'#'+(cover?s:'screen-'+s)
}
$('#options').onclick=()=>{let on=$('nav').classList.toggle('expanded');$('#options').setAttribute('aria-expanded',on)}
all('[data-k]').forEach(b=>b.onclick=()=>{state[b.dataset.k]=b.dataset.v;update()})
all('.open').forEach(b=>b.onclick=()=>{const src=b.querySelector('img');dialog.classList.toggle('free',document.body.classList.contains('large'));$('dialog img').src=src.src;$('dialog strong').textContent=src.alt;dialog.showModal()})
$('#exit').onclick=()=>dialog.close();update()
</script></body></html>`
fs.writeFileSync(path.join(base,'compare.html'),html)
console.log(Object.keys(media).length,html.length)
