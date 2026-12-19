"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

const routes = ["/cabinet","/cabinet/clients","/cabinet/stock","/cabinet/analytics","/cabinet/finances"];
type Position={url:string;top:number;left:number;inside:number};

// Только память открытой вкладки. Поиск и фильтры не пишем в хранилище.
// Запоминаем разделы при переходе через меню, не меняем прямые ссылки и Back.
export function useSectionMemory(){
  const pathname=usePathname();
  const router=useRouter();
  const positions=useRef(new Map<string,Position>());
  const restoring=useRef<string|null>(null);
  useEffect(()=>{
    if(restoring.current!==pathname)return;
    restoring.current=null;
    const saved=positions.current.get(pathname);
    const main=document.getElementById("content");
    if(!main || !saved)return;
    let frame=0;
    function restore(){
      if(!saved || !main || main.querySelector(".skel:not([hidden])"))return;
      window.scrollTo({top:saved.top,behavior:"instant"});
      main.querySelector(".cl-table-wrap")?.scrollTo({left:saved.left,top:saved.inside,behavior:"instant"});
    }
    const resize=new ResizeObserver(()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(restore);
    });
    resize.observe(main);
    function stop(){
      resize.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      for(const type of ["wheel","touchstart","pointerdown","keydown"])window.removeEventListener(type,stop,true);
    }
    const timer=window.setTimeout(stop,1800);
    for(const type of ["wheel","touchstart","pointerdown","keydown"])window.addEventListener(type,stop,true);
    return stop;
  },[pathname]);

  const remember = (to:string,event:{preventDefault:()=>void})=>{
    restoring.current=null;
    if(pathname===to){
      positions.current.delete(to);
      if(scrollY>100){
        event.preventDefault();
        window.scrollTo({top:0,behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
      }
      return;
    }
    if(routes.includes(pathname)){
      const table=document.querySelector(".cl-table-wrap");
      const params=new URLSearchParams(location.search);
      for(const name of ["receive","new","edit","payment","booked"])params.delete(name);
      // Return to the day being reviewed without replaying a booking or client preset.
      if(pathname==="/cabinet"){
        for(const field of Array.from(params.keys()))if(field!=="day" && field!=="view")params.delete(field);
      }
      const selected=document.querySelector(".tabs[role=tablist] [aria-selected=true]")?.getAttribute("href");
      const hash=selected && /^#[a-z0-9-]+$/.test(selected)?selected:"";
      positions.current.set(pathname,{url:pathname+(params.size?"?"+params:"")+hash,
        top:scrollY,left:table?.scrollLeft??0,inside:table?.scrollTop??0});
    }
    const saved=positions.current.get(to);
    if(!saved)return;
    event.preventDefault();
    restoring.current=to;
    router.push(saved.url,{scroll:false});
  };
  return { remember, destination: (href:string) => positions.current.get(href)?.url ?? href };
}
