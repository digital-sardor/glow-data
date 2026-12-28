"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { prepareRoute } from "./route-preparation";
import { cleanPeriodQuery } from "../../lib/prefs";

// Only read-only destinations. Today and Finance can post scheduled expenses.
const reports = "/cabinet/analytics";
// Inventory must be read at navigation time, even after a short background period.
const targets = ["/cabinet/clients", reports];
const primary = new Set(["/cabinet", "/cabinet/finances", "/cabinet/stock", ...targets]);

function allowed() {
  const network = (navigator as Navigator & {connection?: {saveData?: boolean; effectiveType?: string; downlink?:number; rtt?:number}}).connection;
  // A long RTT can trigger Chrome's 3G label even on broadband. Budget a
  // typical 32 KiB route at ~260 ms per Mbps plus two round trips.
  const bandwidth = network?.downlink ?? 0;
  const rtt = network?.rtt ?? 0;
  const slow = network?.effectiveType === "3g" &&
    !(bandwidth >= 1 && rtt >= 200 && 2 * rtt + 263 / bandwidth <= 1100);
  return !slow && document.visibilityState === "visible" && navigator.onLine && !network?.saveData &&
    !["slow-2g", "2g"].includes(network?.effectiveType ?? "") &&
    !document.querySelector('[aria-modal="true"],form[aria-busy="true"],form[data-unsaved="true"]');
}

export function usePrepareSections(pathname: string, analytics: boolean, destination: (href: string) => string) {
  const router = useRouter();
  const prepared = useRef(new Map<string,{url:string; at:number}>());
  const intent = useRef<number | undefined>(undefined);
  const next = useRef("");
  function cancel() { window.clearTimeout(intent.current); }

  function prepare(href: string) {
    if (pathname === href || !targets.includes(href) || (href === reports && !analytics) || !allowed()) return;
    const url = destination(href).split("#")[0];
    // Only replay a known period. Do not prepare client searches or forms.
    if (url !== href && (href !== reports || url !== reports+"?"+cleanPeriodQuery(url.split("?")[1] ?? ""))) return;
    const old = prepared.current.get(href);
    if (old?.url === url && Date.now()-old.at < 30000) return;
    const entry = {url,at:Date.now()};
    prepared.current.set(href,entry);
    prepareRoute(router,url,()=>{
      if (prepared.current.get(href) === entry) prepared.current.delete(href);
    });
  }

  useEffect(()=>{
    const fromMenu = next.current === pathname;
    next.current = "";
    if (!primary.has(pathname)) return;
    let hiddenAt = 0;
    function resume() {
      if (document.hidden) { hiddenAt=Date.now(); return; }
      if (hiddenAt && prepared.current.size && Date.now()-hiddenAt > 5000 && allowed()) {
        prepared.current.clear();
        router.refresh();
      }
      hiddenAt = 0;
    }
    document.addEventListener("visibilitychange",resume);
    // Direct links into a task or a filtered report need no background traffic.
    // A menu transition or a quiet home screen can prepare the next sections.
    const home = pathname === "/cabinet" && !location.search && !location.hash;
    const timers: number[] = [];
    const workers = window.isSecureContext && "serviceWorker" in navigator ? navigator.serviceWorker : null;
    // A first controller can take ownership in the middle of a prefetched
    // request. WebKit can reject that request during the change of controller.
    // Defer only background reads. Never delay a click or an explicit intent.
    let queued = false;
    function queue(afterActivation: boolean) {
      if (queued) return;
      queued = true;
      workers?.removeEventListener("controllerchange", activated);
      targets.filter(href => href !== pathname).forEach((href, i) => {
        timers.push(window.setTimeout(() => prepare(href), afterActivation ? 200 + i * 400 : 700 + i * 800));
      });
    }
    function activated() {
      if (workers?.controller) queue(true);
    }
    if (home || fromMenu) {
      if (workers && !workers.controller) {
        workers.addEventListener("controllerchange", activated);
        // Registration may be unavailable or blocked by the browser.
        timers.push(window.setTimeout(() => queue(true), 2500));
      } else queue(false);
    }
    function stop(){
      workers?.removeEventListener("controllerchange", activated);
      cancel();
      timers.forEach(t=>window.clearTimeout(t));
    }
    // An actual interaction takes precedence over speculative work, including
    // when a sheet opens and closes before its next timer would fire.
    window.addEventListener("pointerdown",stop,true);
    window.addEventListener("keydown",stop,true);
    // A full document navigation starts before pagehide. In that interval
    // WebKit already refuses new fetches from the outgoing document.
    window.addEventListener("beforeunload",stop);
    window.addEventListener("pagehide",stop);
    return ()=>{
      document.removeEventListener("visibilitychange",resume);
      window.removeEventListener("pointerdown",stop,true);
      window.removeEventListener("keydown",stop,true);
      window.removeEventListener("beforeunload",stop);
      window.removeEventListener("pagehide",stop);
      stop();
    };
  },[pathname,analytics,router]);
  return {
    navigating(href:string){ next.current=href; },
    intent(href:string){ cancel(); intent.current=window.setTimeout(()=>prepare(href),90); },
    cancel,
  };
}
