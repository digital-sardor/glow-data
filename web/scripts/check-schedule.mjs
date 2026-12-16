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
  const status=scheduleStatus(data.workflow_runs);
  console.log(JSON.stringify(status));
  if(!status.ok)message="Нет двух успешных плановых проверок с интервалом до 30 минут. Проверьте историю schedule.";
}catch{
  message="Не удалось прочитать историю плановых проверок GitHub.";
}
if(message){
  console.log("::warning::"+message);
  if(process.env.GITHUB_STEP_SUMMARY)appendFileSync(process.env.GITHUB_STEP_SUMMARY,"⚠️ "+message+"\n");
}
