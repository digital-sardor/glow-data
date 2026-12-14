import {readFileSync} from 'node:fs'
import {contrast} from '../src/lib.mjs'
const source=readFileSync(new URL('../src/css/01-tokens.css',import.meta.url),'utf8')
const original=t=>Object.fromEntries([...source.split('/* theme:'+t+' */')[1].split('/* end */')[0].matchAll(/--([\w-]+):\s*([^;]+);/g)].map(m=>[m[1],m[2]]))
export const keys=['garnet','burgundy'],modes=['light','dark']
const scale='bg surface surface-2 surface-3 raised line line-soft line-strong field-line ink ink-2 ink-3 ink-4 accent accent-hover accent-press accent-ink accent-soft accent-soft-2 on-accent focus today tip-bg tip-ink tip-ink-2 tip-line cover-base cover-title'.split(' ')
const values=[
'FAF6F1 FFFCF8 F4ECE6 EDE2DC FFFDFB E3D6CF EFE6DE CFB9B6 927976 301D22 5F4A4C 705859 745E60 77162F 68132C 510B21 791931 F5E3E3 EECBCD FFF8F0 902346 A44B61 321921 FFF4EB E4CCC9 55333A F9EBE0 62132A',
'1B1216 281D21 32262A 413137 36282E 49383F 3B2D33 6A5059 B29699 FFF3E9 E0CCC8 CCB5B4 C7B0AF FFBDC0 F5AEB3 F59EA8 FFB5BA 4D2630 753241 471123 FFCBCA ECA2AC 35252C FFF5ED EFD3CF 644B55 100309 FFF1E4',
'F9F6F8 FFFCFE F1EBF0 EBE0E7 FFFDFE E3D8E0 EFE7EC CABAC4 8A7081 281923 594451 6B5663 745D6C 50152F 411126 320C1E 64183E F1E1EB E5CBDB FFF6FB 751B4C 8C4069 26121F FFF7FC ECD3E4 52324A F8EAF1 4A102C',
'140E15 211921 2C212B 392C39 362734 483544 392938 654A5D AD8FA7 F9EFF6 E1CDD9 C8B0BF BFA6B6 E6ACCD DB9BC0 D88DB3 EFBCD8 442036 6B3453 361026 F6C9E3 D3A4C1 30212D FFF4FB EAD2E3 594052 0B0009 FAE8F5']
function rgb(L,C,H){
 const a=C*Math.cos(H*Math.PI/180),b=C*Math.sin(H*Math.PI/180)
 const x=(L+.39633778*a+.21580376*b)**3,y=(L-.10556135*a-.06385417*b)**3,z=(L-.08948418*a-1.29148555*b)**3
 const v=[4.07674166*x-3.30771159*y+.23096993*z,-1.268438*x+2.6097574*y-.3413194*z,-.004196*x-.7034186*y+1.707615*z]
 if(v.some(c=>c<0||c>1))return rgb(L,C-.003,H)
 return '#'+v.map(c=>Math.round(255*(c<=.0031308?12.92*c:1.055*c**(1/2.4)-.055)).toString(16).padStart(2,'0')).join('').toUpperCase()
}
function make(h,t){
 const i=keys.indexOf(h)*2+modes.indexOf(t),dark=i%2,l=values[i].split(' ')
 if(l.length!==scale.length)throw Error('scale')
 const p=original(t)
 scale.forEach((k,j)=>p[k]='#'+l[j])
 const base=['66, 26, 32','255, 223, 210','52, 21, 44','251, 222, 242'][i]
 for(const k in p)p[k]=p[k].replaceAll(/rgba\((?:18, 24, 38|255, 255, 255),/g,'rgba('+base+',')
 ;[i<2?12:348,74,211,275,143,37].forEach((h,j)=>p['s'+(j+1)]=rgb(dark?.735:.545,j===0?.128:.092,h))
 ;[.94,.85,.75,.64,.51,.36].forEach((v,j)=>p['seq-'+(j+1)]=rgb(dark?1.185-v:v,.04+.014*j,i<2?10:348))
 Object.assign(p,dark?{bad:'#FFAD91','bad-soft':'#492423','bad-line':'#96544A',good:'#9CDBC1',warn:'#F2C98B','s-other':'#A79097'}:{bad:'#9F2A12','bad-soft':'#FFE9DF','bad-line':'#E4B2A2',good:'#235E4C',warn:'#795011','s-other':'#806B76'})
 return p
}
export const sets=Object.fromEntries(keys.map(h=>[h,Object.fromEntries(modes.map(t=>[t,make(h,t)]))]))
export const shared=source.split('/* theme:light */')[0].replace('Manrope','Onest').replace('--d-press: 110ms','--d-press: 120ms')+'\n:root{--display:"Cormorant Garamond",Georgia,serif;--shadow-up:0 -6px 14px rgb(45 18 34 / .045)}\n'
export const tokens=shared+keys.map(h=>modes.map(t=>{
 const selector=h==='garnet'?(t==='light'?':root, [data-theme="light"]':'[data-theme="dark"]'):`:root[data-hue="${h}"][data-theme="${t}"],:root[data-hue="${h}"] [data-theme="${t}"]`
 return selector+' {\n  color-scheme: '+t+';\n'+Object.entries(sets[h][t]).map(([k,v])=>'  --'+k+': '+v+';').join('\n')+'\n}\n'
}).join('')).join('')
export const pairs=['ink surface','ink bg','ink-2 surface','ink-3 bg','ink-3 surface-2','ink-4 surface','accent-ink surface','accent-ink accent-soft','on-accent accent','on-accent accent-hover','on-accent accent-press','good good-soft','warn warn-soft','bad bad-soft','bad surface','tip-ink tip-bg','tip-ink-2 tip-bg','cover-title cover-base','field-line surface','focus surface','today surface',...[1,2,3,4,5,6].map(n=>'s'+n+' surface'),'s-other surface']
export const results=pairs.map((pair,i)=>{const [a,b]=pair.split(' '),min=i<18?4.5:3;const nums=keys.flatMap(h=>modes.map(t=>{let s=sets[h][t];return contrast(s[a],s[b])}));if(nums.some(n=>n<min))throw Error(pair+' '+nums);return {a,b,min,nums}})
