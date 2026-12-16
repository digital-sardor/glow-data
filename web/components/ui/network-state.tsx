"use client";

import { useEffect, useState } from "react";
import { flushRuntime, sample } from "../../lib/runtime-events";
import { Banner } from ".";

// WebKit can interrupt registration when a fresh login immediately navigates away.
function installOfflinePage() {
  if (process.env.NODE_ENV !== "production" || !window.isSecureContext || !("serviceWorker" in navigator)) return;
  const workers = navigator.serviceWorker;
  const script = new URL("/glow-worker.js", location.origin).href;
  if (workers.controller?.scriptURL === script) return;
  // Login is a client-side redirect. The original document can still be replaced
  // by a reload while the first cabinet view is becoming interactive.
  const navigation = performance.getEntriesByType("navigation")[0];
  const fromLogin = navigation && !new URL(navigation.name).pathname.startsWith("/cabinet");
  let timer: number | undefined;
  let pending = false;
  let done = false;
  let paused = false;
  let retries = 0;

  function schedule() {
    if (paused || done || pending || timer !== undefined || document.readyState !== "complete" ||
        document.hidden || !navigator.onLine || workers.controller?.scriptURL === script) return;
    window.addEventListener("beforeunload", leaving);
    timer = window.setTimeout(async () => {
      cancel();
      if (workers.controller?.scriptURL === script) return;
      pending = true;
      try {
        await workers.register(script, { scope: "/", updateViaCache: "none" });
        done = true;
      } catch {
        // Retry once on this page. A later reconnect can start a fresh attempt.
        retries++;
      } finally {
        pending = false;
        if (!done && retries === 1) schedule();
      }
    }, retries ? 1500 : fromLogin ? 2000 : 800);
  }
  function cancel() {
    window.removeEventListener("beforeunload", leaving);
    window.clearTimeout(timer);
    timer = undefined;
  }
  // If another handler cancels navigation, restart the grace period.
  function leaving() { cancel(); schedule(); }
  function pause() { paused = true; cancel(); }
  function resume() { paused = false; retries = 0; schedule(); }
  function visibility() { if (document.hidden) cancel(); else schedule(); }
  window.addEventListener("load", schedule);
  window.addEventListener("pageshow", resume);
  window.addEventListener("pagehide", pause);
  window.addEventListener("online", schedule);
  window.addEventListener("offline", cancel);
  document.addEventListener("visibilitychange", visibility);
  schedule();
  return () => {
    pause();
    window.removeEventListener("load", schedule);
    window.removeEventListener("pageshow", resume);
    window.removeEventListener("pagehide", pause);
    window.removeEventListener("online", schedule);
    window.removeEventListener("offline", cancel);
    document.removeEventListener("visibilitychange", visibility);
  };
}

export function NetworkState() {
  const [offline,setOffline]=useState(false);
  useEffect(()=>{
    const stopInstall = installOfflinePage();
    function disconnected() { setOffline(true); sample("offline"); }
    function connected() { setOffline(false); flushRuntime(); }
    function error(e: ErrorEvent | PromiseRejectionEvent) {
      const cause="reason" in e ? e.reason : e.error;
      if (cause?.name!=="AbortError" && !String(cause?.digest ?? "").startsWith("NEXT_")) sample("script");
    }
    // При возврате из фона Safari может пропустить событие online/offline.
    function syncNetwork(){setOffline(navigator.onLine===false);}
    function hidden(){
      if (document.visibilityState==="hidden") flushRuntime();
      else syncNetwork();
    }
    if (navigator.onLine===false) disconnected();
    const nav=performance.getEntriesByType("navigation")[0];
    if (nav && new URL(nav.name).pathname.startsWith("/cabinet") && performance.now()-nav.startTime<60000) {
      sample("navigation",nav.startTime);
    }
    window.addEventListener("pageshow",syncNetwork);
    window.addEventListener("online",connected);
    window.addEventListener("offline",disconnected);
    window.addEventListener("error",error);
    window.addEventListener("unhandledrejection",error);
    window.addEventListener("pagehide",flushRuntime);
    document.addEventListener("visibilitychange",hidden);
    return ()=>{
      stopInstall?.();
      window.removeEventListener("pageshow",syncNetwork);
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
