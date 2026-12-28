// Read only the completed status and start time of scheduled checks. Do not fetch logs.
import {execFileSync} from "node:child_process";
import {scheduleStatus} from "./reliability-checks.mjs";
import {appendFileSync} from "node:fs";

const repo=process.env.GITHUB_REPOSITORY;
if(!repo || !/^[\w.-]+\/[\w.-]+$/.test(repo))throw new Error("Missing repository");
let message;
try{
  const data=JSON.parse(execFileSync("gh",["api",
    "repos/"+repo+"/actions/workflows/availability.yml/runs?event=schedule&per_page=8"
  ],{encoding:"utf8",timeout:12000,stdio:["ignore","pipe","pipe"]}));
  // A late cadence check fails the workflow. It must not recursively poison
  // the next two probe results once starts have returned to normal.
  const events=data.workflow_runs.filter(r=>r.event==="schedule");
  for (const run of events.filter(r=>r.status==="completed").slice(0,2)) {
    if(run.conclusion==="success" || !Number.isSafeInteger(run.id))continue;
    const {jobs}=JSON.parse(execFileSync("gh",["api","repos/"+repo+"/actions/runs/"+run.id+"/jobs"],
      {encoding:"utf8",timeout:12000,stdio:["ignore","pipe","pipe"]}));
    const job=jobs.find(j=>j.name==="check");
    if(job?.steps?.some(s=>s.name==="Check guest pages without login" && s.conclusion==="success") &&
       job.steps.some(s=>s.name==="Report missing scheduled checks separately" && s.conclusion==="failure"))
      run.conclusion="success";
  }
  const status=scheduleStatus(events);
  console.log(JSON.stringify(status));
  if(!status.ok)message="Нет двух успешных плановых проверок с интервалом до 30 минут. Проверьте историю schedule.";
}catch{
  message="Не удалось прочитать историю плановых проверок GitHub.";
}
if(message){
  console.log("::error::"+message);
  process.exitCode=1;
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,"⚠️ "+message+"\n");
}
