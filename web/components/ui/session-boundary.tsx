"use client";
import { useLayoutEffect } from "react";

const key = "glow.current-view";
const markerCookie = () => document.cookie.split("; ").find(item=>item.startsWith("glow_view="))?.slice(10);

// A cached document must not remain visible or submit to a different session.
export function SessionBoundary({marker}:{marker:string}) {
  useLayoutEffect(()=>{
    let closed=false;
    const root=document.documentElement;
    const cover=()=>{ root.style.visibility="hidden"; root.inert=true; };
    const close=()=>{
      if(closed) return;
      closed=true;
      cover();
      // Cookie removal may win the race with the logout action's redirect.
      // Keep the screen covered in either case, but don't report expiry to
      // the user who deliberately signed out in this document.
      location.replace(document.querySelector("form[data-session-exit]") ? "/login" : "/login?expired=1");
    };
    // Sessions created before this release have no public marker. Use the shared
    // generation until the next login, and always invalidate on explicit logout.
    const managed=markerCookie()!==undefined;
    function verify(){
      const value=markerCookie();
      if((managed || value!==undefined) && value!==marker){close();return;}
      if(!closed){root.style.removeProperty("visibility");root.inert=false;}
    }
    const change=(event:StorageEvent)=>{
      if(event.key==="glow-draft-generation" || (event.key===key && event.newValue!==marker)) close();
    };
    function visibility(){if(!document.hidden)verify()}
    function submit(event:Event){verify();if(closed){event.preventDefault();event.stopImmediatePropagation();}}
    verify();
    if(!closed)try{localStorage.setItem(key,marker)}catch{}
    window.addEventListener("storage",change);
    window.addEventListener("pagehide",cover);
    window.addEventListener("pageshow",verify);
    window.addEventListener("focus",verify);
    document.addEventListener("visibilitychange",visibility);
    document.addEventListener("submit",submit,true);
    const timer=window.setInterval(verify,3000);
    return ()=>{
      window.clearInterval(timer);
      window.removeEventListener("storage",change);
      window.removeEventListener("pagehide",cover);
      window.removeEventListener("pageshow",verify);
      window.removeEventListener("focus",verify);
      document.removeEventListener("visibilitychange",visibility);
      document.removeEventListener("submit",submit,true);
    };
  },[marker]);
  return null;
}
