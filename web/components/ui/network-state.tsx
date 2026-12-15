"use client";

import { useEffect, useState } from "react";
import { flushRuntime, sample } from "../../lib/runtime-events";
import { Banner } from ".";

export function NetworkState() {
  const [offline,setOffline]=useState(false);
  useEffect(()=>{
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator && window.isSecureContext) {
      void navigator.serviceWorker.register("/glow-worker.js", {scope:"/", updateViaCache:"none"})
        .catch(() => { /* Кабинет остаётся доступным в обычной вкладке. */ });
    }
    function disconnected() { setOffline(true); sample("offline"); }
    function connected() { setOffline(false); flushRuntime(); }
    function error(e: ErrorEvent | PromiseRejectionEvent) {
      const cause="reason" in e ? e.reason : e.error;
      if (cause?.name!=="AbortError" && !String(cause?.digest ?? "").startsWith("NEXT_")) sample("script");
    }
    function hidden(){if (document.visibilityState==="hidden") flushRuntime();}
    if (navigator.onLine===false) disconnected();
    const nav=performance.getEntriesByType("navigation")[0];
    if (nav && new URL(nav.name).pathname.startsWith("/cabinet") && performance.now()-nav.startTime<60000) {
      sample("navigation",nav.startTime);
    }
    window.addEventListener("online",connected);
    window.addEventListener("offline",disconnected);
    window.addEventListener("error",error);
    window.addEventListener("unhandledrejection",error);
    window.addEventListener("pagehide",flushRuntime);
    document.addEventListener("visibilitychange",hidden);
    return ()=>{
      window.removeEventListener("online",connected);
      window.removeEventListener("offline",disconnected);
      window.removeEventListener("error",error);
      window.removeEventListener("unhandledrejection",error);
      window.removeEventListener("pagehide",flushRuntime);
      document.removeEventListener("visibilitychange",hidden);
      flushRuntime();
    };
  },[]);
  return offline ? <div role="status" className="network-warning"><Banner tone="warn">Нет связи. Перед повторной отправкой проверьте, сохранилась ли запись.</Banner></div> : null;
}
