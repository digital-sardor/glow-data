// Публичные страницы без сессии. Никаких адресов из окружения или перенаправлений.
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";

const origin="https://glow-data-test.vercel.app";
const targets=[
  ["/","Рабочий кабинет косметолога",['href="/cabinet"','href="/register"']],
  ["/login","Вход в Glow Data",['name="email"','type="password"']],
  ["/admin/login","Вход владельца",['id="owner-email"','id="owner-code"']],
];

async function assetIssue(path,res,type){
  if(path==="/manifest.webmanifest"){
    if(!["application/manifest+json","application/json"].includes(type))return "type";
    const m=await res.json().catch(()=>null);
    if(m?.start_url!=="/cabinet" || m.display!=="standalone" ||
       !Array.isArray(m.icons) || !["/gd-192.png","/gd-512.png"].every(src=>m.icons?.some(icon=>icon.src===src)))return "manifest";
  }else if(path==="/glow-worker.js"){
    if(!["application/javascript","text/javascript"].includes(type))return "type";
    const body=await res.text();
    if(!body.includes("respondWith") || !body.includes("Нет связи с сервером"))return "worker";
  }else{
    if(type!=="image/png")return "type";
    const png=Buffer.from(await res.arrayBuffer());
    const size=Number(path.match(/(\d+)\.png$/)[1]);
    if(png.length<33 || png.toString("hex",0,8)!=="89504e470d0a1a0a" ||
       png.readUInt32BE(16)!==size || png.readUInt32BE(20)!==size ||
       png.toString("ascii",png.length-8,png.length-4)!=="IEND")return "image";
  }
}
const files=["/manifest.webmanifest","/glow-worker.js","/gd-180.png","/gd-192.png","/gd-512.png"];

export async function probe(fetcher=fetch, pause=delay, deep=false, assets=false) {
  // Повторяем только сбойный адрес. Остальные проверки не ждут его таймаута.
  const pages=[...targets];
  if(deep) pages.push(["/api/health"]);
  if(assets) pages.push(["/api/health/backup"],["/api/health/recovery"],...files.map(path=>[path]));
  const result=await Promise.all(pages.map(async ([path,title,markers])=>{
    const health=path==="/api/health" || path==="/api/health/backup" || path==="/api/health/recovery";
    const checks=[];
    for(let n=0;n<3;n++) {
      if(n) await pause(n*3000);
      const start=performance.now();
      let status=0,issue;
      try {
        const res=await fetcher(origin+path,{signal:AbortSignal.timeout(12000),redirect:"manual",cache:"no-store",headers:{accept:files.includes(path)?"*/*":health?"application/json":"text/html"}});
        status=res.status;
        const type=res.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
        if(status!==200)issue=health && status===503?"dependency":"http";
        else if(files.includes(path))issue=await assetIssue(path,res,type);
        else if(type!==(health?"application/json":"text/html"))issue="type";
        else if(health){
          if(!/\bno-store\b/i.test(res.headers.get("cache-control")??""))issue="cache";
          else {
            const data=await res.json().catch(error=>{if(error.name==="SyntaxError")return null;throw error});
            if(data?.ok!==true)issue="dependency";
            else if(Object.keys(data).length!==1)issue="contract";
          }
        }
        else {
          const html=await res.text();
          if(!html.includes(title)||!markers.every(m=>html.includes(m)))issue="content";
        }
        if(!res.bodyUsed)await res.body?.cancel();
      } catch(e){issue=e?.name==="TimeoutError"?"timeout":"network"}
      const ms=Math.round(performance.now()-start);
      checks.push({status,ms,issue:issue??(ms>5000?"slow":null)});
      if(!checks.at(-1).issue)break;
    }
    return {path,checks};
  }));
  return {utc:new Date().toISOString(),ok:result.every(r=>!r.checks.at(-1).issue),result};
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const state=await probe(fetch,delay,process.argv.includes("--deep"),process.argv.includes("--assets"));
  console.log(JSON.stringify(state));
  if(!state.ok)process.exitCode=1;
}
