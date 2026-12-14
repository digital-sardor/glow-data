// Для каждого месяца отдельно отсекаем только хвост этого месяца.
// Закрывающий баланс сохраняет операции всех предыдущих месяцев.
import {aggregate} from '../../demo-data/aggregate.mjs'
import fs from 'node:fs'
const cab=JSON.parse(fs.readFileSync(new URL('../../demo-data/demo-cabinet.json',import.meta.url)))
const monthly=aggregate(cab).months
const day=cab.meta.today.slice(-2)
const series=monthly.map(({key})=>{
 const trimmed={...cab}
 for(const k of ['visits','accruals','payments'])trimmed[k]=cab[k].filter(r=>!r.date.startsWith(key)||r.date<=key+'-'+day)
 const m=aggregate(trimmed).months.find(b=>b.key===key)
 return Object.fromEntries(['cash','revenue','margin','advancesEnd','debtsEnd','visits'].map(k=>[k,m[k]]))
})
const event=aggregate({...cab,meta:{...cab.meta,today:cab.meta.scenarioDay}})
if(day!=='23'||event.dilnoza.balanceMorning!==2e6||event.dilnoza.balanceAfter!==1e6||series.at(-1).revenue-series.at(-2).revenue!==2950000)throw Error('Изменился пример, обновите подписи')
export function align(html){
 return html.replace("const grid = $('.kpi-grid', host);","const tileGrid = $('.kpi-grid', host);")
 .replaceAll('grid.inert =','tileGrid.inert =')
 .replace('window.GD={','window.GD={"matched":'+JSON.stringify(series)+',')
 .replace('prev: p[x.k], series: ms.map((m) => m[x.k])','prev: GD.matched.at(-2)[x.k], series: GD.matched.map((m) => m[x.k])')
 .replace('const cap=host.closest("#screen-finance")?23:31','const cap=23')
 .replaceAll('Ноябрь и октябрь · млн сум','1–23 ноября и 1–23 октября · млн сум')
 .replace('12 месяцев, плавная линия без осей, точка на текущем месяце','Для каждого месяца берём дни с 1-го по 23-е. Для долгов и авансов берём остаток на 23-е.')
 .replace('График — 12 месяцев','Срезы на 23-е за 12 месяцев')
 .replace('Ход за 12 месяцев','Срезы на 23-е за 12 месяцев')
 .replace('обязательство перед клиентами на конец месяца','обязательство перед клиентами на 23 ноября')
 .replace('Число не стоит одно. У каждого показателя есть подпись, сравнение с прошлым месяцем, ход за год и состав. Нажатие раскрывает плитку в подробный вид и складывает обратно.','Для сравнения берём первые 23 дня каждого месяца. Для авансов и долгов показываем остаток на 23-е. Нажмите на показатель, чтобы увидеть точные суммы и состав.')
 .replace(/<small>к \$\{p.full.toLowerCase\(\).*?<\/small>/,'<small>к 1–23 октября</small>')
 .replace('<small>${p.full}: ${fmt(k.prev)}','<small>1–23 октября · ${fmt(k.prev)}')
 .replace('Ноябрь 2026 · нажмите на плитку','1–23 ноября 2026 · нажмите на плитку')
 .replace('>по 23 ноября</span>','>месяц идёт</span>')
}
