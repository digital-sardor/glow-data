;(()=>{
const root=document.documentElement
const media=matchMedia('(prefers-reduced-motion:reduce)')
const still=()=>media.matches||root.classList.contains('shot')||root.classList.contains('via-keys')||root.classList.contains('no-tr')
const appear=(el,ms=180,dy=4)=>{
 if(!el||still()||!el.isConnected||el.getBoundingClientRect().top>innerHeight)return
 el._g11?.cancel()
 el._g11=el.animate([{opacity:.55,transform:`translateY(${dy}px)`},{opacity:1,transform:'none'}],{duration:ms,easing:'cubic-bezier(.23,1,.32,1)'})
}
window.G11={still,appear}
document.addEventListener('keydown',()=>root.classList.add('via-keys'),true)
document.addEventListener('pointerdown',()=>root.classList.remove('via-keys'),true)
media.addEventListener('change',()=>{if(media.matches)document.getAnimations().forEach(a=>a.cancel())})
})()
