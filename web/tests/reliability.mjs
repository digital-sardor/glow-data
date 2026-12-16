import assert from "node:assert/strict";
import {scheduleStatus,databaseStatus,archiveStatus} from "../scripts/reliability-checks.mjs";
import {probe} from "../scripts/monitor-live.mjs";
import {readFile} from "node:fs/promises";

const now=Date.now();
const ago=min=>new Date(now-min*60000).toISOString();
const run=(minutes,overrides={})=>({created_at:ago(minutes),status:"completed",event:"schedule",conclusion:"success",...overrides});
const scheduled=(...events)=>scheduleStatus(events,now).ok;
assert.ok(scheduled(run(1),run(16)));
assert.ok(scheduled(run(0,{status:"queued"}),run(3),run(18)));
for(const pair of [[run(3),run(3)],[run(3)],[run(3,{event:"workflow_dispatch"}),run(8)],[run(5),run(44)],
  [run(31),run(46)],[run(-1),run(10)],[run(5,{conclusion:"failure"}),run(20)],
  [run(12,{status:"queued"}),run(14),run(29)],[run(2),run(2)]]){
  assert.equal(scheduled(...pair),false);
}
const backup=(minutes,status="COMPLETED")=>databaseStatus({backups:[{inserted_at:ago(minutes),status}]},now).ok;
assert.ok(backup(1000));
assert.ok(!backup(2160) && !backup(-1) && !backup(60,"FAILED"));
assert.equal(databaseStatus({pitr_enabled:true},now).ok,false);
assert.equal(databaseStatus({physical_backup_data:{earliest_physical_backup_date_unix:100}},now).ok,false);
const good={ready:true,verified:true,integrity:true};
assert.ok(archiveStatus([good]).ok);
assert.ok(!archiveStatus([]).ok && !archiveStatus([{},good]).ok && !archiveStatus([good,{}]).ok);

const assets=new Map();
for(const size of [180,192,512]){
  const name="/gd-"+size+".png";
  assets.set(name,[await readFile(new URL("../public"+name,import.meta.url)),"image/png"]);
}
assets.set("/glow-worker.js",[await readFile(new URL("../public/glow-worker.js",import.meta.url)),"application/javascript"]);
assets.set("/manifest.webmanifest",[JSON.stringify({start_url:"/cabinet",display:"standalone",icons:[{src:"/gd-192.png"},{src:"/gd-512.png"}]}),"application/manifest+json"]);
const html='Рабочий кабинет косметолога href="/cabinet" href="/register" Вход в Glow Data name="email" type="password" Вход владельца id="owner-email" id="owner-code"';
for(const broken of [null,"/api/health/backup","/api/health/recovery",...assets.keys()]){
  const result=await probe(url=>{
    const path=new URL(url).pathname;
    if(path.startsWith("/api/health"))return Response.json({ok:path!==broken},{headers:{"Cache-Control":"no-store"}});
    const [data,type]=assets.get(path)??[html,"text/html"];
    return new Response(path===broken?"{}":data,{headers:{"Content-Type":type}});
  },async()=>{},true,true);
  assert.equal(result.ok,broken===null);
  assert.equal(result.result.length,11);
  for(const r of result.result)assert.equal(r.checks.length,r.path===broken?3:1);
}
console.log("PASS scheduled history, backup age, fallback, manifest, worker and icons");
