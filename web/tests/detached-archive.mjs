// Local portability drill. Uses a disposable directory, never a substitute for offsite storage.
import {execFileSync} from "node:child_process";
import {mkdtemp,rm,readFile,readdir,stat,rename} from "node:fs/promises";
import {tmpdir} from "node:os";
import {parseEnv} from "node:util";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {mirrorArchive} from "../scripts/archive-mirror.mjs";

const root=fileURLToPath(new URL("../../infra/",import.meta.url));
const base=join(root,".data/backups");
const id=(await readdir(base)).filter(n=>/^\d{13}-[0-9a-f-]{36}$/.test(n)).sort().at(-1);
assert.ok(id);
const key=Buffer.from(parseEnv(await readFile(join(root,".env.local"),"utf8")).GLOW_LOCAL_BACKUP_KEY,"hex");
const destination=await mkdtemp(join(tmpdir(),"glow-copy-check-"));
try{
  await mirrorArchive({key,base,id,destination,requireVolume:false});
  const folder=join(destination,id);
  const run=()=>execFileSync(process.execPath,["--env-file=.env.local","scripts/local-archive.mjs","verify-copy",folder],
    {encoding:"utf8",timeout:240000,stdio:["ignore","pipe","pipe"]});
  const list=async()=>Promise.all((await readdir(folder)).sort().map(async f=>{
    const s=await stat(join(folder,f));return [f,s.size,s.mtimeMs];
  }));
  const before=await list();
  const file=join(folder,"database");
  await rename(file,file+".missing");
  assert.throws(run,e=>e.status===1 && e.stderr.includes("FAIL check read-only archive"));
  await rename(file+".missing",file);
  const [proof,volume]=run().trim().split("\n").map(x=>JSON.parse(x));
  assert.ok(proof.verified && proof.copy && proof.id===id);
  assert.deepEqual(await list(),before);
  console.log(JSON.stringify({unchanged:true,missingRejected:true,verified:proof.verified,elapsedMs:proof.elapsedMs,
    clients:proof.clients,visits:proof.visits,files:proof.originals+proof.thumbnails,...volume}));
}finally{await rm(destination,{recursive:true,force:true})}
