import assert from "node:assert/strict";
import {mirrorArchive} from "../scripts/archive-mirror.mjs";
import {mkdir,rename,readdir,symlink,unlink} from "node:fs/promises";
import {randomBytes,randomUUID} from "node:crypto";
import {mkdtemp,rm,writeFile,readFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {hash,objectName,writePart,inspectArchive} from "../scripts/archive-parts.mjs";

const dir=await mkdtemp(join(tmpdir(),"glow-archive-"));
const key=randomBytes(32),now=Date.now(),id=now+"-"+randomUUID();
const put=(name,data)=>writePart(key,dir,id,name,Buffer.from(data));
const check=(time=now)=>inspectArchive(key,dir,id,time);
try {
  await put("database","synthetic");
  await put("manifest",JSON.stringify({format:1,databaseHash:hash("synthetic"),objects:[{bytes:"5",sha:hash("photo")}]}));
  await assert.rejects(check(),{code:"ENOENT"});
  await put(objectName(0),"photo");
  assert.equal((await check()).ready,false);
  await put("verified-"+randomUUID(),JSON.stringify({at:new Date(now),isolated:0}));
  assert.equal((await check()).ready,true);
  assert.equal((await check(now+86400000)).ready,false);
  assert.equal((await check(now-1)).ready,false);
  await assert.rejects(inspectArchive(randomBytes(32),dir,id));
  await assert.rejects(inspectArchive(key,dir,id+"x"));
  for(const name of ["manifest","database",objectName(0)]){
    const path=join(dir,name),original=await readFile(path),bad=Buffer.from(original);
    bad[bad.length-1]^=1;
    await writeFile(path,bad);
    await assert.rejects(check());
    await writeFile(path,original);
  }
  const file=join(dir,objectName(0));
  await rename(file,file+".real");
  await symlink(file+".real",file);
  await assert.rejects(check());
  await unlink(file);
  await rename(file+".real",file);
  const root=await mkdtemp(join(tmpdir(),"glow-rehearsal-"));
  try{
    const base=join(root,"source"),destination=join(root,"storage");
    await mkdir(base);await mkdir(destination);
    await rename(dir,join(base,id));
    try{
      await writeFile(join(base,id,"excluded.txt"),"should not be copied");
      await assert.rejects(mirrorArchive({key,base,id,destination}));
      const params={key,base,id,destination,requireVolume:false};
      assert.deepEqual(await mirrorArchive(params),{objects:1,verified:true});
      assert.ok(!(await readdir(join(destination,id))).includes("excluded.txt"));
      await assert.rejects(mirrorArchive(params));
      assert.equal((await inspectArchive(key,join(destination,id),id)).ready,true);
    }finally{await rename(join(base,id),dir)}
  }finally{await rm(root,{recursive:true,force:true})}
  await put("rehearsed-"+randomUUID(),JSON.stringify({at:new Date(now+1),isolated:1}));
  assert.equal((await check(now+1)).ready,false);
  console.log("PASS archive integrity, missing part, age, key, binding, incomplete restore");
} finally {
  await rm(dir,{recursive:true,force:true});
}
