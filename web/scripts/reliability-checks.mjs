const minute=60000;

// A manual success, a pending run or two clustered starts cannot prove a regular cadence.
export function scheduleStatus(events, now=Date.now()){
  const scheduled=events.filter(e=>e.event==="schedule");
  const completed=scheduled.filter(e=>e.status==="completed").slice(0,2);
  const ages=completed.map(e=>(now-Date.parse(e.created_at))/minute);
  const gap=ages[1]-ages[0];
  const stuck=scheduled.some(e=>e.status!=="completed" && now-Date.parse(e.created_at)>10*minute);
  const recent=ages.length===2 && ages.every(n=>n>=0 && n<=60) && ages[0]<=30;
  return {ok:recent && gap>=5 && gap<=30 && !stuck && completed.every(e=>e.conclusion==="success"),
    lastSuccessAt:scheduled.find(e=>e.status==="completed" && e.conclusion==="success")?.created_at??null,
    stuck,gapMinutes:Number.isFinite(gap)?Math.round(gap):null,
    lastTwo:completed.map((e,i)=>({ageMinutes:Math.floor(ages[i]),conclusion:e.conclusion}))};
}

export function databaseStatus(data,now=Date.now()){
  const backups=Array.isArray(data.backups)?data.backups:[];
  const times=backups.filter(b=>["COMPLETED","COMPLETED_OK"].includes(b.status)).map(b=>Date.parse(b.inserted_at??b.created_at));
  const physical=data.physical_backup_data;
  const last=Number(physical?.latest_physical_backup_date_unix)*1000;
  const first=Number(physical?.earliest_physical_backup_date_unix)*1000;
  const windowExists=first>0 && last>=first && last<=now;
  if(windowExists)times.push(last);
  const latest=Math.max(...times.filter(t=>Number.isFinite(t) && t<=now));
  const ageHours=Number.isFinite(latest)?Math.floor((now-latest)/3600000):null;
  return {ok:ageHours!==null && ageHours<36,ageHours,listed:backups.length,physical:windowExists,pitr:data.pitr_enabled===true};
}

export function archiveStatus(records){
  const damaged=records.filter(r=>!r.integrity).length;
  return {ok:!!records[0]?.ready && damaged===0,archives:records.length,
    ageHours:records[0]?.ageHours??null,verified:records.filter(r=>r.verified).length,damaged};
}
