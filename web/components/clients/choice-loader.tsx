"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { ClientChoice } from "../../lib/client-choice";

// Lives only inside an open Sheet. A closed dialog cannot keep a directory for a later login.
const empty:ClientChoice[]=[];
export function ChoiceLoader({ inline, purpose, waitForSelection, children }: {
  inline: ClientChoice[] | null;
  purpose: "booking" | "finance";
  waitForSelection?:boolean;
  children: (rows: ClientChoice[], feedback:ReactNode) => ReactNode;
}) {
  const [rows,setRows] = useState<ClientChoice[]|null>(null);
  const [failed,setFailed] = useState(false);
  const [attempt,retry] = useState(0);
  useEffect(() => {
    if (inline) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(),12000);
    let current=true;
    const format=typeof DecompressionStream==="function" && attempt===0 ? "application/gzip" : "application/json";
    fetch("/api/clients/choices?use="+purpose,{signal:controller.signal,cache:"no-store",headers:{accept:format}})
      .then(async response => {
        if(!response.ok)throw Error();
        const data = response.headers.get("content-type")==="application/gzip" && response.body
          ? await new Response(response.body.pipeThrough(new DecompressionStream("gzip"))).json()
          : await response.json();
        if(!Array.isArray(data))throw Error();
        if(current)setRows(data);
      })
      .catch(()=>{ if(current)setFailed(true); })
      .finally(()=>window.clearTimeout(timer));
    return ()=>{current=false; controller.abort(); window.clearTimeout(timer)};
  },[inline,purpose,attempt]);
  const choices=inline??rows;
  const feedback=choices ? null : failed ? <div className="stack-sm">
    <p className="small" role="alert">Не удалось загрузить клиентов. Проверьте соединение.</p>
    <button className="btn btn-sm" type="button" onClick={()=>{setFailed(false);retry(n=>n+1)}}>Повторить</button>
  </div> : <p className="field-hint" role="status">Загружаем клиентов…</p>;
  if(waitForSelection && !choices)return <div className="choice-loading stack-sm">
    {feedback}
    {!failed && <div className="skel" aria-hidden="true">{[0,1,2].map(i=><i key={i} style={{height:44}}/>)}</div>}
  </div>;
  return children(choices??empty,feedback);
}
