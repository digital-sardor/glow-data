"use client";

import { useRef, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { addDays } from "../../lib/periods";

export function WeekStrip({day,today,children}:{day:string;today:string;children:ReactNode}) {
  const router=useRouter();
  const start=useRef<{x:number;y:number}|null>(null);
  function move(delta:number){
    if ((delta > 0 && day > "9999-12-24") || (delta < 0 && day < "1000-01-08")) return;
    const next=addDays(day,delta);
    router.push(next===today?"/cabinet":"/cabinet?day="+next,{scroll:false});
  }
  return <nav className="week" aria-label="Неделя"
    onTouchStart={e=>{const p=e.touches[0];start.current=e.touches.length===1?{x:p.clientX,y:p.clientY}:null;}}
    onTouchCancel={()=>{start.current=null;}}
    onTouchEnd={e=>{
      const from=start.current;
      start.current=null;
      if(!from || e.touches.length || e.defaultPrevented) return;
      const p=e.changedTouches[0];
      if(!p || from.x<28 || from.x>innerWidth-28)return;
      const dx=p.clientX-from.x;
      if(Math.abs(dx)<55 || Math.abs(dx)<2*Math.abs(p.clientY-from.y))return;
      if(e.cancelable)e.preventDefault();
      move(dx<0?7:-7);
    }}
    onKeyDown={e=>{
      if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
      const links=Array.from(e.currentTarget.querySelectorAll("a"));
      const position=links.indexOf(e.target as HTMLAnchorElement);
      if(position<0)return;
      if(e.key==="PageDown"||e.key==="PageUp"){e.preventDefault();move(e.key==="PageDown"?7:-7);return;}
      const target=e.key==="ArrowRight"?position+1:e.key==="ArrowLeft"?position-1:
        e.key==="Home"?0:e.key==="End"?links.length-1:null;
      if(target!==null&&links[target]){e.preventDefault();links[target].focus();}
    }}>{children}</nav>;
}
