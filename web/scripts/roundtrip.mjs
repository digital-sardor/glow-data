import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";

const root=fileURLToPath(new URL("../../",import.meta.url));
const input=readFileSync(root+"infra/check-roundtrip.sql","utf8");
const cloud=process.argv[2]==="--cloud";
const opts={cwd:root,input,encoding:"utf8",timeout:75000,stdio:["pipe","pipe","pipe"]};
try {
  const raw=cloud ? execFileSync(process.execPath,["web/scripts/cloud-sql.mjs"],{
    ...opts,env:{...process.env,CLOUD_SUPABASE_REF:"omvegxoyyvfyorehybag"}
  }) : execFileSync("docker",["compose","--env-file","infra/.env.local","-f","infra/compose.yaml",
    "exec","-T","db","psql","-XqAt","-1","-v","ON_ERROR_STOP=1","-U","postgres","-d","glow","-f","-"],opts);
  const {tables_checked,rows_checked,differences,references_checked,dangling,required_tables,unvalidated}=JSON.parse(raw);
  const ok=required_tables===8 && tables_checked>=8 && rows_checked>=0 && differences===0 &&
    references_checked>0 && dangling===0 && unvalidated===0;
  console.log(JSON.stringify({cloud,ok,tables_checked,rows_checked,differences,references_checked,dangling,required_tables,unvalidated}));
  if(!ok) process.exitCode=1;
} catch {
  console.error("Проверка временных таблиц не завершилась.");
  process.exitCode=1;
}
