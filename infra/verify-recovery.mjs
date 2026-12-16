// Runs outside the application, without .env.local, Vercel, the primary project or archive keys.
// Only the public project reference is needed alongside a Supabase CLI maintenance login.
import {execFileSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
const ref=process.argv[2];
assert.match(ref??"",/^[a-z]{20}$/,"Pass the reference of the dedicated recovery project");
assert.notEqual(ref,"omvegxoyyvfyorehybag","Refusing the live project");
const sql=fileURLToPath(new URL("./verify-recovery.sql",import.meta.url));
try{
  const raw=execFileSync("npx",["--yes","supabase@latest","db","query","--remote="+ref,"--file",sql,"--yes","-o","json"],{
    encoding:"utf8",timeout:65000,stdio:["ignore","pipe","pipe"],maxBuffer:128*1024,
    env:{PATH:process.env.PATH,HOME:process.env.HOME,TMPDIR:process.env.TMPDIR}
  });
  const parsed=JSON.parse(raw.trim());
  const data=(Array.isArray(parsed)?parsed:parsed.rows)[0].report;
  const report=typeof data==="string"?JSON.parse(data):data;
  const result={};
  for(const field of ["ok","sealed","scheduled","recent"]) {
    assert.equal(typeof report[field],"boolean");
    result[field]=report[field];
  }
  for(const field of ["copies","usable","damaged","unconfirmed","bytes","ageMinutes","nightAgeMinutes",
    "expectedObjects","restoredObjects","missingOrWrongSize","lastAuditMinutes"]){
    assert.ok(Number.isSafeInteger(report[field])||report[field]===null);
    result[field]=report[field];
  }
  console.log(JSON.stringify(result));
  if(!result.ok||!result.sealed||!result.scheduled||!result.recent)process.exitCode=1;
}catch{
  console.error("Не удалось проверить отдельный резервный проект. Проверьте идентификатор и авторизацию Supabase CLI.");
  process.exitCode=1;
}
