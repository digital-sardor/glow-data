import {align} from './periods.mjs'
// Запуск из любой папки. Исходники изданий 09 и «Грань света» читаются без записи.
import fs from 'node:fs'
import {fileURLToPath} from 'node:url'
import {sets,keys,modes,results,tokens} from './palette.mjs'
import foundations from '../src/sections/02-foundations.mjs'
import * as lib from '../src/lib.mjs'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=f=>fs.readFileSync(f,'utf8')
const old=read('../brandbook-glow-data-v9.html'),facet=read('../facet/brandbook-facet-v1.html')
const files=JSON.parse(facet.split('const files=')[1].split(', small=')[0])
const fonts=facet.match(/@font-face\{.*?\}/g).join('\n')
const data=name=>'data:image/webp;base64,'+fs.readFileSync(name).toString('base64')
const art=`:root{--petal:url(${files.light[2]});--petal-night:url(${files.dark[2]});--wine:url(${data('burgundy.webp')});--wine-night:url(${data('burgundy-dark.webp')})}`
const logo=(name='master')=>files[name][2].replace('fill="#791931"','fill="currentColor"').replace('<svg ','<svg class="x-logo" ')
const ico=lib.ico
const tag=(txt,style='')=>`<span class="tag tag-${style||'accent'}">${txt}</span>`
const a=(id,label)=>`<a href="#${id}" class="x-link">${label}${ico('arrow-right')}</a>`
const sub=(t,n='')=>`<div class="sub"><h3>${t}</h3><p>${n}</p></div>`
const pair=(l,r)=>`<div class="g2">${l}${r}</div>`
const body=old.split('<main>')[1].split('</main>')[0].trim()
const chapters=body.split(/\n(?=<section class="sec[" ])/).map(s=>({id:s.match(/id="([^"]+)"/)[1],title:s.match(/data-title="([^"]+)"/)[1],s}))
const groups=Object.fromEntries(old.split('<div class="toc-group">').slice(1).flatMap(s=>[...s.split('</nav>')[0].matchAll(/data-toc="([^"]+)"/g)].map(m=>[m[1],s.match(/<span>([^<]+)<\/span>/)[1]])))
const get=id=>chapters.find(c=>c.id===id)
const section=(id,title,lead,html)=>({id,title,s:`<section class="sec" id="${id}" data-title="${title}"><header class="sec-head"><div class="sec-n">00</div><h2>${title}</h2><p class="lead">${lead}</p></header>${html}</section>`})
function add(after,id,title,lead,html,group=groups[after]){chapters.splice(chapters.indexOf(get(after))+1,0,section(id,title,lead,html));groups[id]=group}
function replace(id,lead,html){const ch=get(id);ch.s=section(id,ch.title,lead,html).s}
const huePicker=`<div class="x-picker" role="group" aria-label="Вариант палитры"><button data-hue-pick="garnet"><i></i>Гранат</button><button data-hue-pick="burgundy"><i></i>Бургунди</button></div>`
const download=(k,l)=>`<button class="btn" data-file="${k}">${ico('arrow-down')}${l}</button>`
get('cover').s=`<section class="sec sec-bare" id="cover" data-title="Обложка"><div class="x-hero"><div class="x-glass"></div><div class="x-folio">Грань света <i></i> Издание 10</div><div class="x-hgroup"><h1>${logo()}</h1><p>Рабочее пространство косметолога</p></div><div class="x-first">${a('directions','Листать книгу')}${a('practice','К приёму')}</div></div></section>`
add('cover','directions','Гранат и бургунди','В основе обеих версий — стеклянный лепесток. Выберите характер света. Кнопки, поверхности, подписи и графики изменятся во всей книге. День и ночь переключаются отдельно.',
`<div class="x-covers">${keys.map((k,i)=>`<button data-hue-pick="${k}"><span class="x-crop"></span><span><b>${i?'Бургунди':'Гранат'}</b>${sets[k].light.accent}${ico('check')}</span><small>${i?'Холодный винный тон. Сливовая тень и светлая пудровая бумага.':'Тёплый глубокий красный. Молочный фон и медовые блики.'}</small></button>`).join('')}</div>
${sub('Что посмотреть сначала')}<div class="x-path">${a('practice','Пройти приём Дилнозы')}${a('screen-client','Посмотреть карту клиента')}${a('screen-finance','Проверить финансы')}${a('delivery','Забрать материалы')}</div>
<p class="cap">Предложение от 12 декабря 2026 года. В галерее «Архив 09» сохранены снимки действовавшего интерфейса. Обе версии цвета относятся только к этой книге.</p>`)
add('directions','signature','Одна грань на встречу','В крупном плане видны тонкие рёбра стекла. В карте клиентки они становятся отметками о завершённых процедурах. Выберите событие и проследите за курсом.',`<div class="x-study"><div class="x-etch"></div><div class="x-progress"><div class="x-meta">Дилноза · курс из четырёх процедур</div><h3 id="x-course"></h3><div id="x-ribs"></div><div id="x-course-note" aria-live="polite"></div></div></div><div class="x-events" id="x-events">${['10 сентября','8 октября','5 ноября','19 ноября','26 ноября'].map((s,i)=>`<button data-event="${i}">${s}</button>`).join('')}</div>
${sub('Где заканчивается шкала','Шаги не заменяют расчёты. Возврат денег не стирает посещение.')}
<div class="g2"><div class="card card-pad"><b>Завершённый визит</b><p class="cap">Заполняем группу целиком и рядом пишем количество. В компактном списке оставляем только текст «3 из 4».</p></div><div class="card card-pad"><b>Перенос или отмена</b><p class="cap">Согласованную дату меняем в плане. Отметки о проведённых процедурах остаются на месте.</p></div></div>`)
add('signature','direction-photo','Лицо в кадре','Рекламный портрет передаёт характер бренда. Снимки приёма служат для сравнения. У них разные правила света, кадрирования и обработки.',`<div class="x-portrait"><img alt="Синтетический портрет для обложки" src="${files.face[2]}"><div><blockquote>«Как вы себя чувствовали <em>после нашей встречи?</em>»</blockquote><p>На портрете оставляем фактуру кожи и естественное выражение лица. Для обложки допустим боковой свет. Для наблюдения фиксируем условия съёмки.</p>${a('photos','Сравнить два кадра')}</div></div>
${sub('Снимок в кабинете')}<div class="x-facts"><div><b>Один ракурс</b>Сохраняем расстояние и положение лица. Рядом указываем визит и дату.</div><div><b>Нейтральное поле</b>Цвет интерфейса остаётся снаружи. Внутри кадра нет тонирования, фильтра или цветного блика.</div><div><b>Согласие отдельно</b>Снимок из карты не переходит в рекламу или на аватар автоматически. В книге используются вымышленные лица.</div></div>`)
add('direction-photo','physical','Бумага и переплёт','Рельеф стекла можно перенести на хлопковую бумагу бескрасочным тиснением. На ткани достаточно одной светлой надписи.',`<img class="x-journal" alt="Концепция бумажной карточки и ежедневника Glow Data" src="${files.journal[2]}"><p class="cap">Эскиз для гранатовой версии. Оттенок ткани и плотность фольги выбираем по физической пробе. Для производства берём контуры знака.</p>
<div class="x-paper">${keys.map((k,i)=>`<div style="background:${sets[k].light.accent}">${logo()}<span>${i?'Бургунди':'Гранат'}</span></div>`).join('')}</div>`)
replace('wordmark','У Glow Data две оптические версии надписи. В компактной штрихи немного толще, чтобы буквы оставались открытыми при малом размере.',`<div class="duo">${modes.map((t,i)=>`<div data-theme="${t}"><span class="duo-tag">${i?'Тёмная':'Светлая'}</span><div class="x-sign">${logo()}</div></div>`).join('')}</div>
${sub('Размеры и свободное поле','Свободное поле вокруг надписи равно половине её высоты. Показываем фактический размер в пикселях.')}
<div class="stage stage-plain">${[48,28,20,16].map(n=>`<div class="x-size"><span>${n} px · ${n>24?'основная':'компактная'}</span><div style="width:${n*3860/756}px">${logo(n>24?'master':'compact')}</div></div>`).join('')}</div>
${sub('Ошибки применения')}${get('wordmark').s.slice(get('wordmark').s.indexOf('<div class="g4 wm-miss"')).replace('</section>','')}<div class="x-downloads">${download('master','Основная SVG')}${download('compact','Компактная SVG')}</div>`)
const paired=cb=>keys.map(h=>`<div data-panel-hue="${h}">${cb(h)}</div>`).join('')
replace('color','Слева светлый вариант, справа тёмный. Меняйте палитру вверху книги. Нажмите на код цвета, чтобы скопировать его.',paired(h=>foundations.find(s=>s.id==='color').html({tokens:sets[h],lib}).replace('Тёмная · графит','Тёмная').replace(/<p class="cap">Палитра рядов[^<]+/,'<p class="cap">Шесть рядов рассчитаны в OKLCH. При близких оттенках опираемся на подпись, форму и порядок. Минимальный контраст приведён в следующей главе.')))
replace('contrast','Каждую пару считаем по яркости двух цветов в sRGB. Порог для текста — 4,5 к 1, для границ и графики — 3 к 1. Здесь проверяются базовые пары, фактические наложения проверяем на экранах.',`<div class="x-matrix"><div class="x-mrow"><b>Текст или линия / фон</b><b>Гранат<br>день</b><b>Гранат<br>ночь</b><b>Бургунди<br>день</b><b>Бургунди<br>ночь</b></div>${results.map(({a,b,nums,min})=>`<div class="x-mrow"><span>${a} / ${b}<small>от ${min}</small></span>${nums.map((n,i)=>{let p=sets[keys[i>>1]][modes[i%2]];return `<span><i style="background:${p[b]};color:${p[a]}">${min===3?'●':'Аа'}</i>${n.toFixed(2).replace('.',',')}</span>`}).join('')}</div>`).join('')}</div><p class="cap">${results.length} пар × 4 варианта. Для каждого ряда графика добавляем числовую подпись или доступ к таблице.</p>`)
replace('type','Cormorant Garamond для имени, заголовков книги и названий экранов. Onest для действий, таблиц и сумм. Курсив допускаем один раз внутри крупной фразы.',`<div class="x-type"><span>Дд <em>Аа</em></span><p>Внимание к деталям</p></div><div class="x-type x-sans"><span>Дд Аа</span><p>1 000 000 сум</p></div>${get('type').s.split('</header>')[1].split('</section>')[0].replace(/<div class="tspec">[\s\S]*?(?=<div class="tspec"><small><b>Заголовок блока)/,`<div class="tspec"><small>Заголовок главы · 36–68 px</small><div class="x-display">Закрытие приёма</div></div><div class="tspec"><small>Заголовок экрана · 30–38 px</small><div class="x-display" style="font-size:34px">Сегодня</div></div>`).replace('Цифры, знак','Крупные цифры')}`)
add('screens-list','practice','Один приём целиком','Пройдите учебный визит 19 ноября. Можно проверить снимок, смоделировать потерю связи и увидеть, как меняются аванс, запас препарата и план. Камера, хранилище и платежи отключены.',`<div class="x-controls"><button class="btn" data-reset>Начать заново</button><label class="x-fail"><input type="checkbox" id="x-offline">Обрыв при сохранении</label></div><div id="x-practice" tabindex="-1"></div><div class="x-path">${a('screen-today','День целиком')}${a('screen-close','Изменить оплату')}${a('screen-client','Карта после визита')}</div>`)
add('practice','course-ledger','Куда ушёл аванс','В контрольном примере 26 ноября клиентка прерывает курс. Сравните два момента, чтобы увидеть, почему полученные деньги и выручка расходятся.',`<div class="x-events"><button data-final="0">После третьего визита</button><button data-final="1">После возврата</button></div><div id="x-ledger" aria-live="polite"></div><p class="cap">Три разовые процедуры по 1 200 000 сум дают 3 600 000 сум. До пересчёта начислено 3 000 000. Разница 600 000 уменьшает аванс. Остальные 400 000 возвращаем клиентке.</p>
${sub('Проверка склада','Здесь все клиенты. В итогах курса выше учитывается только Дилноза.')}
<div class="x-batches">${['A','B'].map((b,i)=>`<div><b>Партия ${b}</b><div class="x-stock">${'<i></i>'.repeat(i?1:5)}${i?'<i class="left"></i>'.repeat(4):''}</div><p>${i?'1 из 5 списан · 4 осталось на 2 000 000 сум':'5 из 5 списано · 3 другим клиентам и 2 Дилнозе'}</p></div>`).join('')}</div><p class="cap">Закупки 4 500 000 сум. Списано 2 500 000 сум, осталось на 2 000 000 сум. Возврат денег не меняет склад.</p>`)
add('course-ledger','operator','Панель владельца','Владелец сервиса управляет кабинетами. Личные карточки клиенток и их фотографии остаются внутри соответствующего кабинета.',`<div class="x-owner"><div>${logo('compact')}<div class="x-ops">${['Кабинеты','Оплаты','Входящие'].map((k,i)=>`<button data-op="${i}">${k}</button>`).join('')}</div></div><div id="x-admin" aria-live="polite"></div></div><p class="cap">Образец пустой панели. У подписки сервиса и у кассы специалиста разные источники. В панели не подставляем выручку клиентки вместо платежа за сервис.</p>`)
const common='Гранат и бургунди меняют одни и те же роли. На уровне компонента обращаемся к роли, например --accent-ink. Полное описание доступно в CSS.'
replace('tokens',common,`<label class="x-filter">Найти переменную<input type="search" id="x-vars" placeholder="Например, accent"></label><div id="x-vars-list" class="x-matrix"><div class="x-mrow"><b>Роль</b><b>Гранат<br>день</b><b>Гранат<br>ночь</b><b>Бургунди<br>день</b><b>Бургунди<br>ночь</b></div>${Object.keys(sets.garnet.light).filter(k=>sets.garnet.light[k].startsWith('#')).map(k=>`<div class="x-mrow" data-var="${k}"><span>--${k}</span>${keys.flatMap(h=>modes.map(t=>`<button data-copy="${sets[h][t][k]}"><i style="background:${sets[h][t][k]}"></i>${sets[h][t][k]}</button>`)).join('')}</div>`).join('')}</div><p hidden id="x-vars-empty">Такой переменной нет.</p><div class="x-downloads">${download('css','Все переменные CSS')}</div>`)
replace('handoff','До решения Сардора в продукте остаётся «Чистовик». Для переноса этой редакции сначала собираем пробный экран и сверяем его с четырьмя цветовыми вариантами.',`<div class="x-facts"><div><b>Подключить основу</b>Подключить шрифты. Загрузить CSS из главы «Материалы». В корне страницы задать data-hue="garnet" или "burgundy", data-theme="light" или "dark".</div><div><b>Сверить детали</b>Проверить навигацию, цифры, фокус, тонкие линии и статусы. В книге свой набор SVG. Для продукта сохранить действующие Phosphor до отдельного решения.</div><div><b>Проверить на устройстве</b>Открыть запись, прошлую фотографию, закрыть визит и сверить итог. Провести проверку на настоящем iPhone и ноутбуке.</div></div><p class="cap">Исходники новой редакции лежат в docs/brand/edition-10/. Команда сборки — node docs/brand/edition-10/build.mjs. Оригинал издания 09 остаётся на месте.</p>`)
add('handoff','review','Проверка макета','Отмечайте пункты при просмотре. Результат остаётся в этом браузере. Записи в приложении не меняются.',`<div id="x-list">${[['directions','Сравнить оба цвета днём и ночью'],['practice','Добавить снимок и повторить сохранение после обрыва'],['screen-close','Проверить расчёт при изменении оплаты и количества'],['screen-client','Посмотреть вкладки и следующий шаг на телефоне'],['course-ledger','Сверить возврат 400 000 сум и остаток партии B'],['screen-finance','Проверить границу неполного месяца'],['contrast','Сверить контраст подписи и кнопки']].map(([id,s])=>`<div><label><input type="checkbox" data-q="${id}">${s}</label>${a(id,'Открыть')}</div>`).join('')}</div><div class="x-controls"><span id="x-total" role="status"></span><button class="btn" data-clear>Снять отметки</button></div>`)
add('review','delivery','Материалы','Надпись выгружается в цвете выбранной темы и палитры. В файле стилей есть сразу все четыре сочетания. Шрифты можно подключить отдельно.',`<div class="x-downloads">${[['master','Основная надпись'],['compact','Компактная надпись'],['css','Переменные CSS'],['fonts','Шрифты CSS'],['icons','Иконки SVG'],['cover','Текущая обложка WebP'],['license','Лицензии']].map(p=>download(...p)).join('')}</div><p class="cap">Основа — издание 09, учебный кабинет из docs/demo-data и расчёты из docs/domain.md. Надпись и оптика развивают концепцию «Грань света». Обложки, предметная композиция и портрет созданы с помощью ИИ. Для обложки выгружается изображение без текста.</p>`)

get('versions').s=get('versions').s.replace('<div class="ver ',`<div class="ver cur"><b>10</b><h4>Грань света · предложение</h4><p>12 декабря. Две палитры, обе темы, учебный визит, сверка и сравнение с изданием 09. Решение о переносе остаётся за Сардором.</p></div><div class="ver"><b>09</b><h4>Чистовик</h4><p>10 декабря. Графитовая тема, синий акцент, упрощённые поверхности, правила движения и снимки приложения.</p></div><div class="ver `)
get('screen-finance').s=get('screen-finance').s.replaceAll('Ноябрь 2026 · закрытый месяц','1–23 ноября 2026 · месяц идёт').replace('Месяц одной страницей: пять показателей со сравнением, ход выручки, должники и состав по услугам. Деньги в плитках — в миллионах, точные суммы — в таблице операций.','Срез демонстрационного кабинета на 23 ноября. Суммы ниже относятся ко всем клиентам. Итог сравниваем только за одинаковое число дней.')
get('screen-today').s=get('screen-today').s.replace('На телефоне кнопка «Записать клиента» закреплена над нижней панелью.','Нажмите на запись Дилнозы, чтобы перейти к приёму.')
get('screen-close').s=get('screen-close').s.replace(/Нажмите «Завершить приём»[^<]+/,'Проверьте расход и остаток партии. Каждая рамка — самостоятельный пример. Для непрерывного визита откройте «Один приём целиком».')
for(const ch of chapters){
 if(ch.id.startsWith('night-')){
  groups[ch.id]='Архив 09'
  ch.title='09 · '+ch.title
  ch.s=ch.s.replace(/data-title="[^"]+"/,'data-title="'+ch.title+'"').replace(/<h2>[^<]+/,'<h2>'+ch.title).replace('</header>','</header><p class="x-archive">Архив издания 09. Цвета и правила ниже относятся к «Чистовику».</p>')
  continue
 }
 if(ch.id!=='versions')ch.s=ch.s.replaceAll('один синий акцент','один акцент').replace('Синяя кнопка','Главная кнопка').replaceAll('Нейтральная бумага и navy','Бумага и винный акцент').replace('Нейтральный графит','Нейтральное поле снимка').replace('Синий фон искажает цвет кожи на фото (D-020)','Одинаковые условия просмотра снимков').replace('Синяя тёмная тема','Тонирование снимков').replaceAll('Синий: это обязательство, а не доход','Это обязательство перед клиентом').replaceAll('сплошной navy','сплошной акцент').replaceAll('Синяя подложка и синяя граница','Подложка и контрастная граница').replaceAll('синяя подложка','тональная подложка').replaceAll('тихой синей','тихой тональной').replaceAll('жирным синим','жирным цветным').replaceAll('жирный синий','жирный цветной').replaceAll('обведён синим','выделен цветом')
}
for(const id of ['screen-visit','screen-close']){
 const ch=get(id)
 ch.s=ch.s.replaceAll('data-before="1000000"','data-before="2000000"')
   .replaceAll(/(Аванс до приёма<\/div><div class="hero-num">|Осталось <b>|Аванс: |Аванс до приёма<\/span><span class="m"><b>)1 000 000/g,'$12 000 000')
}
get('directions').s=get('directions').s.replace('<div class="x-path">','<div class="x-path"><a class="x-link" href="compare.html">Сравнить 09 и 10 ↗</a>')
const numbered=chapters.map((ch,i)=>{ch.n=String(i+1).padStart(2,'0');return ch.s.replace(/<div class="sec-n">\d+/,'<div class="sec-n">'+ch.n)}).join('\n')
const toc=[...new Set(chapters.map(ch=>groups[ch.id]))].map(name=>{
 const list=chapters.filter(ch=>groups[ch.id]===name)
 return `<div class="toc-group"><div class="toc-head"><span>${name}</span><span class="toc-count">${list.length}</span></div>${list.map(ch=>`<a href="#${ch.id}" data-toc="${ch.id}"><span class="toc-n">${ch.n}</span><span class="toc-t">${ch.title}</span></a>`).join('')}</div>`
}).join('')
const archive=read('../src/css/01-tokens.css').split('/* theme:light */')[1].split('/* end */')[0].replace(':root, [data-theme="light"]',':root[data-theme=light] section[id^=night-]')
 +read('../src/css/01-tokens.css').split('/* theme:dark */')[1].split('/* end */')[0].replace('[data-theme="dark"]',':root[data-theme=dark] section[id^=night-]')+'section[id^=night-]{--font:Manrope,sans-serif;font-family:var(--font);background:var(--bg);color:var(--ink);padding-inline:18px}'
const extras={css:['glow-data-v10.css','text/css',tokens],fonts:['glow-fonts.css','text/css',fonts],icons:['glow-icons.svg','image/svg+xml',read('../icons.svg')],license:['fonts.txt','text/plain',files.licenses[2].split('\nLucide\n')[0]]}
let result=old.replace(/<main>[\s\S]*?<\/main>/,()=>'<main>\n'+numbered+'\n</main>').replace(/<nav class="toc" id="toc">.*?<p class="toc-empty"/,()=>'<nav class="toc" id="toc">'+toc+'<p class="toc-empty"')
.replace('57 глав',chapters.length+' глав').replaceAll('издание 09','издание 10').replace('Издание 09 · ноябрь','Издание 10 · декабрь').replace('Ноябрь 2026</span><span>'+chapters.length,'Декабрь 2026</span><span>'+chapters.length)
.replaceAll('gd-theme','gd-v10-theme').replace('<html lang="ru"', '<html lang="ru" data-hue="garnet"')
.replace('<span>Glow Data</span></a>\n  <div class="rail-sub">',logo('compact')+'</a>\n  <div class="rail-sub">')
.replace('Найти главу" autocomplete','Поиск по книге" autocomplete')
.replace('<div class="progress" aria-hidden',huePicker+'<div class="progress" aria-hidden')
.replace('</style>',()=>'\n'+fonts+tokens+art+read('edition.css')+archive+'</style>')
.replace('</head>',`<script>try{let hue=new URLSearchParams(location.search).get('hue')||localStorage.getItem('gd-v10-hue');if(hue==='burgundy')document.documentElement.dataset.hue=hue}catch{}</script></head>`)
.replace(/const hit = !q \|\| a.textContent.toLowerCase\(\).includes\(q\);/,'const hit = !q || a.textContent.toLowerCase().includes(q) || (a._keywords||"").includes(q.replaceAll("ё","е"));')
.replace('if (el) { const box = $(\'[data-close]\', app);','if (el && !el.closest("#screen-close")) { const box = $(\'[data-close]\', app);')
.replace('</body>',()=>`<dialog class="x-dialog" id="x-dialog"><button class="icon-btn" aria-label="Закрыть" data-dismiss>${ico('close')}</button><div id="x-zoom"></div></dialog><script>window.xFiles=${JSON.stringify(extras)};\n${read('edition.js')}\n</script></body>`)
result=result.replace(/(<link rel="icon" href=")[^"]+/,()=>'<link rel="icon" href="'+facet.match(/<link rel="icon" href="([^"]+)/)[1])
if(chapters.length!==66||groups.cover!=='Бренд'||!result.includes('class="x-logo"'))throw Error('Проверьте исходные разделы')
result=result.replace('"balanceMorning":1000000','"balanceMorning":2000000')
.replaceAll('закрытый месяц','по 23 ноября')
.replace('const a = GD.cur.days.map((d) => d[key]), b = GD.prev.days.map((d) => d[key]);','const cap=host.closest("#screen-finance")?23:31;const a = GD.cur.days.slice(0,cap).map((d) => d[key]), b = GD.prev.days.slice(0,cap).map((d) => d[key]);')
.replace('for (const d of [1, 8, 15, 22, 29])','for (const d of [1, 8, 15, 22, 29].filter(day=>day<=n))')
.replace('filter((_, i) => i % 3 === 0 || i === arr.length - 1)','filter((_, i) => cap===23 || i % 3 === 0 || i === arr.length - 1)')
// Длинные data URI внутри наследуемых переменных сильно замедляют смену палитры в Chromium.
const images=[]
result=result.replace(/url\((data:image\/webp;base64,[^)]+)\)/g,(_,uri)=>{
 images.push(uri.slice(uri.indexOf(',')+1))
 return 'var(--local-img-'+images.length+')'
})
result=result.replace('<style>',()=>`<script>
(function(){
 const urls=${JSON.stringify(images)}.map((src,i)=>{
 const bytes=Uint8Array.from(atob(src),x=>x.charCodeAt(0))
 const url=URL.createObjectURL(new Blob([bytes],{type:'image/webp'}))
 return '--local-img-'+(i+1)+':url('+url+');'
 })
 const style=document.createElement('style');style.textContent=':root{'+urls.join('')+'}';document.head.append(style)
})()
</script><style>`)
result=result.replace('<div class="rail-foot"><span>Декабрь 2026</span>','<div class="rail-foot"><a href="compare.html">Сравнить 09 и 10 ↗</a>').replace('new ResizeObserver(() => { const one = root.offsetWidth','new ResizeObserver(() => requestAnimationFrame(() => { const one = root.offsetWidth').replace('drawResult(); } }).observe(root);','drawResult(); } })).observe(root);')
.replace("$$('.seg').forEach(placeSeg);\n    document.dispatchEvent", "placeSeg(document.getElementById('theme-seg'));\n    document.dispatchEvent")
fs.writeFileSync('brandbook-glow-data-v10.html',align(result))
fs.writeFileSync('glow-data-v10.css',tokens)
console.log(chapters.length,results.length*4,result.length)
