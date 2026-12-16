import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
const input=`with recent as (select checked_at,ok,backup_ok,mirror_ok from gd_ops.checks order by checked_at desc limit 2)
select json_build_object(
  'active',exists(select 1 from cron.job where jobname='glow-availability-v1' and active),
  'mirrorPassed',count(*) filter(where mirror_ok),'backupPassed',count(*) filter(where backup_ok),'runs',count(*),'passed',count(*) filter(where ok),
  'ageSeconds',floor(extract(epoch from now()-max(checked_at))),
  'gapSeconds',floor(extract(epoch from max(checked_at)-min(checked_at))),
  'errors24h',(select count(*) from gd_ops.checks where (not ok or backup_ok=false or mirror_ok=false) and checked_at>now()-interval '1 day')
) from recent`;
try{
  const raw=execFileSync(process.execPath,[fileURLToPath(new URL("./cloud-sql.mjs",import.meta.url))],
    {input,encoding:"utf8",stdio:["pipe","pipe","pipe"],timeout:60000,env:{...process.env,CLOUD_SUPABASE_REF:"omvegxoyyvfyorehybag"}});
  const {active,runs,mirrorPassed,backupPassed,passed,ageSeconds,gapSeconds,errors24h}=JSON.parse(raw);
  const ok=active===true && runs===2 && passed===2 && mirrorPassed===2 && backupPassed===2 && ageSeconds>=0 && ageSeconds<=660 && gapSeconds>=180 && gapSeconds<=660;
  console.log(JSON.stringify({ok,active,runs,mirrorPassed,backupPassed,passed,ageSeconds,gapSeconds,errors24h}));
  if(!ok)process.exitCode=1;
}catch{console.error("Нет результата независимого мониторинга.");process.exitCode=1}
