// Не передаёт архивы, ключи и содержимое таблиц. В отчёте только агрегаты.
import {execFile} from "node:child_process";
import {promisify} from "node:util";
import {probe} from "./monitor-live.mjs";
import {scheduleStatus,databaseStatus,archiveStatus} from "./reliability-checks.mjs";
import {backupCheck} from "./cloud-backup-check.mjs";
const run=promisify(execFile);
async function json(cmd,args){
  const {stdout}=await run(cmd,args,{timeout:90000,maxBuffer:1024*1024}).catch(e=>{
    // A failing audit still contains a useful report. Never turn its failure into success.
    if(e.code===1 && (args.includes("audit") || args.includes("scripts/cloud-integrity.mjs") || args.includes("scripts/cloud-watch.mjs")) && !e.killed && e.stdout) return e;
    throw e;
  });
  return JSON.parse(stdout.slice(stdout.indexOf("{")));
}
async function checked(fn){
  try{return await fn()}catch{return {ok:false,status:"unavailable"}}
}
const [site,schedule,cloud,files,local,offsite,watch,mirror]=await Promise.all([
  checked(async()=>{const result=await probe(fetch,undefined,true,true);return {ok:result.ok,pages:result.result.length,retries:result.result.filter(r=>r.checks.length>1).length,failed:result.result.filter(r=>r.checks.at(-1).issue).map(r=>r.path)}}),
  checked(async()=>{
    const data=await json("gh",["api","repos/digital-sardor/glow-data/actions/workflows/availability.yml/runs?event=schedule&per_page=8"]);
    return scheduleStatus(data.workflow_runs);
  }),
  checked(async()=>{
    const data=await json("npx",["--yes","supabase@latest","backups","list","--remote=omvegxoyyvfyorehybag","-o","json"]);
    return databaseStatus(data);
  }),
  checked(()=>json(process.execPath,["scripts/cloud-integrity.mjs"])),
  checked(async()=>{
    const {records}=await json(process.execPath,["--env-file=.env.local","scripts/local-archive.mjs","audit"]);
    return archiveStatus(records);
  }),
  checked(()=>backupCheck()),
  checked(()=>json(process.execPath,["scripts/cloud-watch.mjs"])),
  checked(()=>backupCheck("mirror")),
]);
// A local drill does not establish that the remote system can be recovered.
const report={site,schedule,cloudDatabase:cloud,photoMetadata:files,local,offsite,watch,mirror};
const blockers=Object.keys(report).filter(k=>!report[k].ok);
const automatedChecksPassed=blockers.length===0;
if(!mirror.restored)blockers.push("restoreDrill");
if(!Number.isInteger(mirror.nightAge)||mirror.nightAge>=2160)blockers.push("nightlyBackup");
blockers.push("fullProjectFailover");
console.log(JSON.stringify({...report,fullProjectFailover:"notVerified",blockers}));
process.exitCode=automatedChecksPassed?2:1;
