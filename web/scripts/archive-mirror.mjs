// Переносится только проверенная зашифрованная копия с локального стенда.
// Внешний носитель должен быть смонтирован владельцем. В сеть скрипт не обращается.
import {copyFile,chmod,mkdir,lstat,readdir,rename,rm,realpath,stat} from "node:fs/promises";
import {randomUUID} from "node:crypto";
import {join,resolve,sep} from "node:path";
import assert from "node:assert/strict";
import {each,inspectArchive,objectName} from "./archive-parts.mjs";

export async function mirrorArchive({key,base,id,destination,requireVolume=true}){
  assert.match(id,/^\d{13}-[0-9a-f-]{36}$/);
  const origin=await realpath(base);
  const target=await realpath(resolve(destination));
  assert.ok(target!==origin && !target.startsWith(origin+sep));
  const root=await stat(target);
  assert.ok(root.isDirectory());
  if(requireVolume)assert.notEqual(root.dev,(await stat(origin)).dev,"Нужен отдельный носитель");
  const source=join(origin,id);
  assert.ok((await lstat(source)).isDirectory());
  const proof=await inspectArchive(key,source,id);
  assert.ok(proof.ready,"Копия не прошла проверку или старше суток");
  const files=["manifest","database",...Array.from({length:proof.objects},(_,i)=>objectName(i)),
    ...(await readdir(source)).filter(name=>/^verified-[0-9a-f-]{36}$/.test(name))];
  const pending=join(target,".pending-"+randomUUID());
  await mkdir(pending,{mode:0o700});
  try{
    await each(files,async name=>{
      const from=join(source,name),to=join(pending,name);
      assert.ok((await lstat(from)).isFile());
      await copyFile(from,to);
      await chmod(to,0o600);
    });
    const check=await inspectArchive(key,pending,id);
    assert.ok(check.ready && check.objects===proof.objects);
    // Не заменяем существующие архивы, включая неполные.
    assert.ok(!(await readdir(target)).includes(id),"Архив уже существует");
    await rename(pending,join(target,id));
    return {objects:check.objects,verified:true};
  }catch(error){
    await rm(pending,{recursive:true,force:true});
    throw error;
  }
}
