import {backupCheck} from "./cloud-backup-check.mjs";
try {
  const result=await backupCheck(process.argv[2]);
  console.log(JSON.stringify(result));
  if(!result.ok)process.exitCode=1;
}catch{console.error("Проверка резервирования не завершилась.");process.exitCode=1}
