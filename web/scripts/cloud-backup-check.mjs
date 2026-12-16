// No arbitrary destinations and no archive download. Only numeric/boolean summaries.
const stageNames=new Set(["config","list","snapshot","files","encrypt","store","readback","decrypt","rehearsal","proof","retention"]);
export async function backupCheck(mode="status"){
  if(!["status","verify","run"].includes(mode)||!process.env.CRON_SECRET)throw Error("Configuration");
  const response=await fetch("https://glow-data-test.vercel.app/api/ops/backup?mode="+mode,{
    redirect:"error",cache:"no-store",signal:AbortSignal.timeout(305000),
    headers:{Authorization:"Bearer "+process.env.CRON_SECRET}});
  const data=await response.json();
  if(!response.ok || data.ok!==true)return {ok:false,status:response.status,stage:stageNames.has(data.stage)?data.stage:"unverified"};
  if(mode==="status")return {ok:data.rehearsed===true && Number.isInteger(data.ageHours) && data.ageHours>=0 && data.ageHours<36 && data.count>0,
    ageHours:Number(data.ageHours),count:Number(data.count),rehearsed:data.rehearsed===true};
  const result={ok:true,created:data.created===true};
  for(const name of ["bytes","tables","rows","files","links","differences","dangling"]){
    if(!Number.isSafeInteger(data[name])||data[name]<0)throw Error("Invalid summary");
    result[name]=data[name];
  }
  result.ok=result.tables>=8 && result.links>0 && result.files>0 && result.differences===0 && result.dangling===0;
  return result;
}
