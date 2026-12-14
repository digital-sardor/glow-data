import fs from 'node:fs'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createRequire} from 'node:module'
import path from 'node:path'
const here=fileURLToPath(new URL('.',import.meta.url))
const read=f=>fs.readFileSync(path.join(here,f),'utf8')
const web=createRequire(new URL('../../../web/package.json',import.meta.url))
const {renderToStaticMarkup}=web('react-dom/server'),react=web('react')
const icons=await import(pathToFileURL(path.join(here,'../../../web/node_modules/@phosphor-icons/react/dist/ssr/index.es.js')))
const map={day:'CalendarDots',clients:'Users',money:'Wallet',reports:'ChartLine',stock:'Package',list:'Rows',more:'DotsThree',settings:'SlidersHorizontal',add:'Plus',right:'CaretRight',left:'CaretLeft',down:'CaretDown',up:'CaretUp',search:'MagnifyingGlass',clock:'Clock',moon:'Moon',sun:'Sun',person:'UserCircle',check:'Check',done:'CheckCircle',x:'X',reset:'ArrowCounterClockwise',camera:'Camera',chat:'ChatCircleText',alert:'WarningCircle',medicine:'Syringe',trend:'TrendUp',cash:'Money',card:'CreditCard',out:'ArrowUpRight',diag:'ArrowDownRight',next:'ArrowRight',prev:'ArrowLeft',queue:'ListChecks',dot:'Circle',book:'BookOpen',info:'Info',expand:'ArrowsOut',image:'ImageSquare',filter:'FunnelSimple',minus:'Minus',calendar:'CalendarBlank',time:'CalendarCheck',tag:'Tag',edit:'PencilSimple',tools:'GearSix',file:'ClipboardText',magnify:'MagnifyingGlassPlus',table:'Table',bars:'ChartBar',bell:'Bell',swap:'ArrowsLeftRight',dash:'SquaresFour',box:'Cube',eye:'Eye',exit:'SignOut',link:'LinkSimple',contrast:'CircleHalf',target:'Target',stack:'Stack',arrow:'ArrowDown',sort:'ArrowsDownUp',lock:'LockSimple',save:'FloppyDisk',star:'Sparkle'}
const symbols=Object.entries(map).map(([n,k])=>{
 let p=icons[k+'Icon']||icons[k]
 if(!p)throw Error(k)
 return renderToStaticMarkup(react.createElement(p)).replace(/^<svg[^>]+>/,`<symbol viewBox="0 0 256 256" id="gd-${n}">`).replace('</svg>','</symbol>')
}).join('')
export const src=read('../edition-11/brandbook-glow-data-v11.html')
const logo=src.match(/<svg class="x-logo".*?<\/svg>/)[0]
const licenses=read('../../../web/node_modules/@phosphor-icons/react/LICENSE')+'\n'+JSON.parse(src.match(/window.xFiles=(\{.*?\});\s*\n/)[1]).license[2]
const fonts=src.match(/@font-face\{font-family:"(?:Onest|Cormorant Garamond)".*?\}/g).join('\n')
const data=JSON.parse(read('../../demo-data/demo-cabinet.json'))
const now=data.meta.scenarioDay
const imgs={}
for(let {id} of data.clients)for(let kind of ['ava','before','after']){
 const f=path.resolve(here,'../src/assets/faces/'+id+'-'+kind+'.webp')
 if(fs.existsSync(f))imgs[id+kind]='data:image/webp;base64,'+fs.readFileSync(f).toString('base64')
}
const open=new Set(data.visits.filter(v=>v.date>now||v.date===now&&v.time>='11:30').map(v=>v.id))
const pack={
 people:data.clients.map(({id,name,source,firstSeen,phone,notes,contraindications,birthday,createdOn})=>({id,name,source,firstSeen,phone,notes,contraindications,birthday,createdOn})),
 services:data.services,preps:data.preparations,batches:data.batches.filter(b=>b.received<=now),
 tasks:data.agreements.filter(a=>a.created<now&&a.result!=='сделано'),
 schedule:data.visits.map(v=>({id:v.id,c:v.clientId,s:v.lines[0].serviceId,date:v.date,time:v.time,fee:v.amount,lot:v.batchUse[0]?.batchId||'',qty:v.batchUse[0]?.qty||0,cost:v.batchUse.reduce((n,x)=>n+x.amount,0),note:v.note,photos:open.has(v.id)?[]:v.photos.map(x=>x.type),done:!open.has(v.id)})).concat(data.appointments.map(a=>({id:a.id,c:a.clientId,s:a.serviceId,date:a.date,time:a.time,fee:data.services.find(s=>s.id===a.serviceId).price,lot:'',qty:0,cost:0,note:'',photos:[],done:false}))),
 payments:data.payments.filter(p=>p.date<=now&&!open.has(p.visitId)).map(p=>({c:p.clientId,visit:p.visitId,date:p.date,type:p.method,amount:p.type==='in'?p.amount:-p.amount})),now,imgs
}
if(pack.schedule.filter(v=>v.done).length!==402)throw Error('Проверьте день')
const safe=s=>JSON.stringify(s).replaceAll('<','\\u003c')
export const workspace=`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Glow Data · Рабочий кабинет</title><link rel="icon" href="${src.match(/<link rel="icon" href="([^"]+)/)[1]}"><style>${fonts}
${read('workspace.css')}</style></head><body>
<svg aria-hidden="true" style="display:none"><defs>${symbols}</defs></svg>
<div id="shell"><aside id="rail"><a id="brand" href="#day" aria-label="Glow Data · Сегодня">${logo}</a><div id="sidebar"></div></aside><div id="container"><header id="bar"></header><main id="desk"></main></div><nav id="dock" aria-label="Разделы"></nav></div>
<dialog id="layer" aria-labelledby="dlHead"></dialog><div id="notice" role="status"></div>
<script>const DATA=${safe(pack)};${read('desk.js')}\n${read('insights.js')}\n${read('events.js')}</script><!--${licenses.replaceAll('--','—')}--></body></html>`
fs.writeFileSync(path.join(here,'workspace.html'),workspace)
