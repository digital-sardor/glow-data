(()=>{
const $=s=>document.querySelector(s),$$=s=>[...document.querySelectorAll(s)]
const notify=(k,v)=>parent.postMessage({g11:k,v},'*')
const style=document.createElement('style')
style.textContent=`
body>iframe[hidden],body.cab12 .book{display:none!important}html,body{margin:0;scrollbar-width:thin;scroll-padding-top:0!important}
body .rail,body .topbar,body .book-foot,body .skip,body #rail-scrim{display:none!important}
body .book,body .main{display:block;min-height:0}
body main{padding:0!important}
body main>.sec{display:none!important}
body main>.sec.active{display:block!important;max-width:none;margin:0;padding:14px!important;border:0;min-width:0}
body main>.sec>.sec-head{display:none}
body main>.sec.active.picked>:not(.g2){display:none!important}
body main>.sec.active.picked>.g2{display:block!important;grid-template-columns:1fr!important}
body main>.sec.active.picked figure.cc:not(.only-plot){display:none!important}
body main>.sec.active.picked figure.cc.only-plot{width:100%;margin:0}
body main>.sec.active .stage{max-width:100%}
body main>.sec.active .v-iconquery{top:0}
body main>.sec.active .v8-peek{top:6px}
body main>.sec.active .screen-demo>.stage{padding:8px;border:0;background:transparent}
body .rv,body .rv.in{opacity:1!important;transform:none!important}
body main .app-top{top:0}
body main .stage:has(.frame){padding-inline:0!important}
body main>.sec.active .toc-empty{display:none}
body:not(.v-allow) main>.sec.active~section{display:none!important}
@media(max-width:460px){body main>.sec.active{padding:8px!important}}
`
document.head.append(style)
let frame12,chosen12
const show=({id,j,mode,device,reset})=>{
 const next=({'screen-today':'day','screen-client':'client/c-01','screen-visit':'visit/v-0003','screen-close':'close/v-0003','screen-finance':'money',practice:'day'})[id]
 if(frame12)frame12.hidden=!next
 const showDesk=window.P12&&next
 document.body.classList.toggle('cab12',Boolean(showDesk))
 if(showDesk){
 if(!frame12){
 frame12=document.createElement('iframe')
 frame12.title='Рабочий кабинет'
 frame12.setAttribute('sandbox','allow-scripts')
 frame12.style.cssText='width:100%;height:100dvh;display:block;border:0'
 frame12.srcdoc=new TextDecoder().decode(Uint8Array.from(atob($('#app-source').textContent),c=>c.charCodeAt(0)))
 document.body.append(frame12)
 }
 const send=()=>frame12.contentWindow?.postMessage({theme12:mode,route12:next},'*')
 frame12.onload=send
 if(chosen12!==id)send()
 else frame12.contentWindow?.postMessage({theme12:mode},'*')
 chosen12=id
 }
 const sec=document.getElementById(id)
 if(!sec)return
 if(reset){document.querySelectorAll('dialog[open]').forEach(x=>x.close());document.querySelectorAll('.fl-pop:not(.fl-pop-static)').forEach(x=>x.remove());document.querySelectorAll('.toasts .toast').forEach(x=>x.remove())}
 $('main>.active')?.classList.remove('active')
 $$('.only-plot').forEach(c=>c.classList.remove('only-plot'))
 sec.classList.add('active');sec.classList.toggle('picked',j!=null)
 if(j!=null)sec.querySelectorAll('figure.cc')[j]?.classList.add('only-plot')
 if(document.documentElement.dataset.theme!==mode)$('#theme-seg [data-set-theme='+mode+']').click()
 if(id.startsWith('screen-')&&device==='phone')sec.querySelector('[data-role=dev] [data-v=phone]')?.click()
 if(id.startsWith('screen-')&&device==='laptop')sec.querySelector('[data-role=dev] [data-v=laptop]')?.click()
 GDK.revealAll()
 GDK.placeAll()
 if(reset)scrollTo(0,0)
 requestAnimationFrame(()=>{window.dispatchEvent(new Event('resize'));GDK.placeAll();notify('shown',id)})
}
window.addEventListener('message',e=>{
 if(e.source!==parent||!e.data?.g11)return
 if(e.data.g11==='show')show(e.data.v)
 if(e.data.g11==='scroll')scrollTo(0,e.data.v)
})
document.addEventListener('click',e=>{
 let a=e.target.closest('a[href^="#"]')
 if(a&&document.getElementById(a.hash.slice(1))?.matches('main>.sec')){e.preventDefault();e.stopImmediatePropagation();notify('goto',a.hash.slice(1))}
},true)
document.addEventListener('click',e=>{
 const b=e.target.closest('[data-probe]')
 if(b&&window.G11)notify('goto',G11.catalog[b.dataset.probe][0])
})
notify('ready',1)
})()
