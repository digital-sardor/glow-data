// Не передаёт архивы, ключи и содержимое таблиц. В отчёте только агрегаты.
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {probe} from "./monitor-live.mjs";
const run=promisify(execFile);
async function json(cmd,args){
  const {stdout}=await run(cmd,args,{timeout:60000,maxBuffer:1024*1024});
  return JSON.parse(stdout.slice(stdout.indexOf("{")));
}
async function checked(fn){
  try{return await fn()}catch{return {ok:false,status:"unavailable"}}
}
const [site,schedule,cloud,files,local]=await Promise.all([
  checked(async()=>{const result=await probe(fetch,undefined,true);return {ok:result.ok,pages:result.result.length}}),
  checked(async()=>{
    const data=await json("gh",["api","repos/digital-sardor/glow-data/actions/workflows/availability.yml/runs?event=schedule&per_page=2"]);
    const events=data.workflow_runs;
    const minutes=events.map(e=>Math.floor((Date.now()-Date.parse(e.created_at))/60000));
    return {ok:events.length===2 && events.every(e=>e.conclusion==="success") && minutes.every(n=>n>=0 && n<=60),
      lastTwo:events.map((e,i)=>({ageMinutes:minutes[i],conclusion:e.conclusion}))};
  }),
  checked(async()=>{
    const data=await json("npx",["--yes","supabase@latest","backups","list","--remote=omvegxoyyvfyorehybag","-o","json"]);
    const backups=data.backups??[];
    const available=backups.some(b=>b.status==="COMPLETED"||b.status==="COMPLETED_OK");
    const physical=!!data.physical_backup_data?.earliest_physical_backup_date_unix;
    return {ok:available||physical,listed:backups.length,physical,pitr:data.pitr_enabled===true};
  }),
  checked(()=>json(process.execPath,["scripts/cloud-integrity.mjs"])),
  checked(async()=>{
    const {records}=await json(process.execPath,["--env-file=.env.local","scripts/local-archive.mjs","audit"]);
    return {ok:!!records[0]?.ready,archives:records.length,verified:records.filter(r=>r.verified).length};
  }),
]);
console.log(JSON.stringify({site,schedule,cloudDatabase:cloud,photoMetadata:files,local,independentCloudRestore:"notVerified"}));
if([site,schedule,cloud,files,local].some(item=>!item.ok))process.exitCode=1;
