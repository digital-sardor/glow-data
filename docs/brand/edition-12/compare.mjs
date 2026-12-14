import {readings,changes} from './readings.mjs'
const read=f=>fs.readFileSync(f,'utf8')
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {gzipSync} from 'node:zlib'
process.chdir(path.dirname(fileURLToPath(import.meta.url)))
const books=[11,12].map(n=>fs.readFileSync('../edition-'+n+'/brandbook-glow-data-v'+n+'.html','utf8'))
const fonts=books[1].match(/@font-face\{font-family:"(?:Onest|Cormorant Garamond)".*?\}/g).join('\n')
const all=Object.fromEntries([...books[1].matchAll(/<section class="sec[^>]*?id="([^"]+)" data-title="([^"]+)"/g)].map(m=>[m[1],m[2]]))
const topics={
 operator:'Вместо одних пустых состояний доступны 37 учебных кабинетов. Выбор статуса фильтрует список. У одного кабинета видны только общие данные.',
 fields:'Форма записи и расчёт помещаются плотнее. Проверьте, остаются ли видны условия оплаты и ошибки при вводе.',
 buttons:'Сохранили размеры нажатия, сократили расстояние между примерами. Попробуйте отказ и повтор в учебном чеке.',
 motion:'Меньше места между примерами. Время отклика и правила уменьшения движения сохранены.',
 navigation:'Применение нижнего меню можно проверить в связанном кабинете через раздел «Приём».',
 photos:'Управление снимками сохранено. Сравните положение элементов на телефоне.',
 states:'Сохранены оба варианта темы и переключение отдельных состояний.',
 reference:'Те же 35 проверок. Строки стали компактнее. Для работы с переходами откройте полную книгу.',
 kpi:'Плитки и мини-графики ниже. При нажатии по-прежнему открываются точные значения и состав.',
 tables:'Сводка и фильтры занимают меньше места. При выборе строк верхний итог следует за выбором.',
 period:'Рядом с датами осталось пояснение о сравнении. Проверьте отмену и применение периода.',
 practice:'Слева отдельный сценарий. Справа рабочий кабинет с общей памятью внутри примера. Выберите Дилнозу, завершите приём и откройте финансы за день.',
 'clients-area':'Список и боковые сведения занимают меньше места. В отдельном кабинете есть карта каждого клиента.',
 'analytics-area':'Вкладки показывают период, число людей и знаменатель. Исправлены доли по диапазонам цен и оба одинаковых пика.',
 'stock-area':'Плотнее сетка препаратов. Анализ остатка и сроков доступен отдельно в разделе инфографики.',
 'chart-rules':'Вместо поиска названия диаграммы можно выбрать рабочий вопрос. Три группы отделяют основное от сверок и исследований.',
 'course-ledger':'Схема показывает одно распределение, подробный расчёт остался на странице. Меньше отступов между суммами.',
 'screen-today':'Слева статическая рамка дня, справа интерактивное расписание. Откройте соседний день и вернитесь к 19 ноября.',
 'screen-visit':'На узком экране действия закреплены снизу, прошлый визит и предупреждение видны сразу.',
 'screen-client':'В № 12 карта зависит от состояния визита. При первом открытии Дилноза ещё не прошла третью процедуру.',
 'screen-close':'Справа итог работает в общей модели. Закрытие меняет остатки, историю и деньги в этой вкладке.',
 'screen-finance':'Слева срез книги на 23 ноября. Справа живой день 19 ноября. Сравнивайте доступ к расшифровкам, суммы относятся к разным датам.',
}
const notes=changes
const graphKeys=['charts','charts-compare','charts-progress','charts-time','charts-stock']
const list=[]
for(const [id,title] of Object.entries(all)){
 if(id==='cover'||id.startsWith('night-'))continue
 if(graphKeys.includes(id)){
 const s=books[1].split('id="'+id+'" data-title=')[1].split('\n<section class="sec"')[0]
 const items=[...s.matchAll(/<figure class="cc [^>]+>\s*<div class="cc-head"><div><h4>([^<]+)/g)]
 items.forEach((m,j)=>list.push({id,key:id+'.'+j,j,name:m[1],note:notes[list.filter(v=>v.j!=null).length],group:'Инфографика'}))
 continue
 }
 const ix=Object.keys(all).indexOf(id)
 const group=ix<17?'Правила и основа':ix<29?'Компоненты':ix<36?'Инфографика':ix<43?'Таблицы и состояния':ix<57?'Рабочие экраны':'Передача и проверка'
 list.push({id,key:id,name:title,group,note:topics[id]||'Проверьте, как более компактная сетка влияет на чтение. Содержание и шрифты сохранены.'})
}
if(list.filter(v=>v.j!=null).length!==25)throw Error('Проверьте графики '+list.filter(v=>v.j!=null).length)
const payload=books.map(s=>gzipSync(s,{level:7}).toString('base64'))
const shell=read('compare-template.html')
fs.writeFileSync('compare.html',shell.replace('/*FONTS*/',()=>fonts).replace('/*DATA*/',()=> 'const list='+JSON.stringify(list)+',compressed='+JSON.stringify(payload)+';').replace('/*INSIDE*/',()=>JSON.stringify(read('inside.js'))))
console.log('Сравнение',list.length,'разделов и карточек')
