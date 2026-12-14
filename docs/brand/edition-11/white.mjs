import {keys,modes,sets,results} from '../edition-10/palette.mjs'
import {contrast} from '../src/lib.mjs'
// Основа одинакова для обеих палитр. Гранат влияет только на роли, чувствительные к бренду.
const tones={
 light:'FFFFFF FFFFFF F6F7F9 EDEFF3 FFFFFF E2E5EA EEF0F4 CBD0D8 858D9A 171A22 414853 5C6472 636B79',
 dark:'101114 191B20 21242B 2C3038 252830 353A44 292D35 515763 8993A4 F5F6FA D4D8DF B1B9C6 A5ADBD'
}
const series={
 light:'96702B 167985 6469A4 497A65 B45A46 747987',
 dark:'DEBB73 64BECA A6AFE5 81C29B E6A08B A1AAB9'
}
const brand={
 garnet:{light:'77162F 641026 500B20 7B1632 F9EDF1 F1D6DE FFFFFF 8F2845 A22F50 902541',dark:'FFA6B8 FFBDCA FF91A9 FFB1C0 39212E 633144 38111C FFC3CE FF9EB4 F490A6'},
 burgundy:{light:'50152F 421127 330B1F 5D173B F5EDF5 E9D7E6 FFFFFF 792155 893163 792452',dark:'DFACCF E8BEDD D69CC1 EFBEDC 352236 5C3453 30182C F0CAE5 DFAACE DBA1C7'}
}
let repl=new Map()
function change(obj,k,v){const key=obj[k];if(repl.has(key)&&repl.get(key)!==v)throw Error('Collision '+k);repl.set(key,v);obj[k]=v}
const palette=structuredClone(sets)
for(const h of keys)for(const t of modes){
 const p=palette[h][t],night=t==='dark'
 const set=(names,str)=>names.split(' ').forEach((k,i)=>change(p,k,'#'+str.split(' ')[i]))
 set('bg surface surface-2 surface-3 raised line line-soft line-strong field-line ink ink-2 ink-3 ink-4',tones[t])
 set('accent accent-hover accent-press accent-ink accent-soft accent-soft-2 on-accent focus today s1',brand[h][t])
 set('s2 s3 s4 s5 s6 s-other',series[t])
 set('good good-soft good-line warn warn-soft warn-line bad bad-soft bad-line',night?'81DDB4 17352D 376855 F2C77D 382C19 76603B FFA891 442524 82443C':'15614A E5F5EE BCE5D2 805008 FFF5DE EFD89B AF321D FFF0EC F5C3B7')
 set('tip-bg tip-ink tip-ink-2 tip-line',night?'262A32 F7F8FC CFD5DE 484F5C':'1B1E27 FFFFFF D4D9E2 343843')
 if(!night)change(p,'cover-base','#FFFFFF')
}
export const checks=results.map(({a,b,min})=>{let nums=keys.flatMap(h=>modes.map(t=>contrast(palette[h][t][a],palette[h][t][b])));if(nums.some(n=>n<min))throw Error([a,b,nums]);return{a,b,min,nums}})
export function neutral(s){
 return s.replace(/#[a-fA-F0-9]{6}(?!\w)/g,k=>repl.get(k)||k).replace(/rgba\((66, 26, 32|52, 21, 44),/g,'rgba(24, 29, 41,').replace(/rgba\((255, 223, 210|251, 222, 242),/g,'rgba(240, 245, 255,')
}
export function updateHtml(s){
 let i=0
 s=neutral(s).replace(/<div class="x-mrow"><span>[\w-]+ \/ [\w-]+<small>.*?<\/div>/g,line=>{
 const c=checks[i++];let j=0
 return line.replace(/<\/i>\d+,\d{2}/g,()=>'</i>'+c.nums[j++].toFixed(2).replace('.',','))
 })
 if(i!==checks.length)throw Error(i+' contrast rows')
 return s
 .replace('Тёплый глубокий красный. Молочный фон и медовые блики.','Белая основа, графитовый текст и глубокий гранат для действий.')
 .replace('Холодный винный тон. Сливовая тень и светлая пудровая бумага.','Та же белая основа с более холодным винным акцентом.')
 .replace('Белая бумага, тёмные чернила, один акцент.','Белый фон, тёмный текст, один акцент.')
 .replace('Бумага и винный акцент','Белая поверхность и винный акцент')
 .replace('Кнопки, поверхности, подписи и графики изменятся во всей книге.','Меняются активные элементы и основные ряды графиков. Текст и нейтральные поверхности остаются прежними.')
}
