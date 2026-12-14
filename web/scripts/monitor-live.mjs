// Публичные страницы без сессии. Никаких адресов из окружения или перенаправлений.
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const origin="https://glow-data-test.vercel.app";
const targets=[
  ["/","Рабочий кабинет косметолога",['href="/cabinet"','href="/register"']],
  ["/login","Вход в Glow Data",['name="email"','type="password"']],
  ["/admin/login","Вход владельца",['id="owner-email"','id="owner-code"']],
];

export async function probe(fetcher=fetch, pause=delay, deep=false) {
  const result=[];
  for(const [path,title,markers] of (deep ? [...targets,["/api/health",null,[]]] : targets)) {
    const checks=[];
    for(let n=0;n<3;n++) {
      if(n) await pause(n*3000);
      const start=performance.now();
      let status=0,issue;
      try {
        const res=await fetcher(origin+path,{signal:AbortSignal.timeout(12000),redirect:"manual",cache:"no-store",headers:{accept:"text/html"}});
        status=res.status;
        if(status!==200)issue="http";
        else if(path==="/api/health"){ if((await res.json()).ok!==true)issue="dependency"; }
        else if(!res.headers.get("content-type")?.includes("text/html"))issue="type";
        else {
          const html=await res.text();
          if(!html.includes(title)||!markers.every(m=>html.includes(m)))issue="content";
        }
      } catch(e){issue=e.name==="TimeoutError"?"timeout":"network"}
      const ms=Math.round(performance.now()-start);
      checks.push({status,ms,issue:issue??(ms>5000?"slow":null)});
      if(!checks.at(-1).issue)break;
    }
    result.push({path,checks});
  }
  return {utc:new Date().toISOString(),ok:result.every(r=>!r.checks.at(-1).issue),result};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const state=await probe(fetch,delay,process.argv.includes("--deep"));
  console.log(JSON.stringify(state));
  if(!state.ok)process.exitCode=1;
}
