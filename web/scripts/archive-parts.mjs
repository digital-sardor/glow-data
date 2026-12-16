import {randomBytes,createCipheriv,createDecipheriv,createHash} from "node:crypto";
import {writeFile,readdir,open} from "node:fs/promises";
import {constants} from "node:fs";
import {join} from "node:path";
import assert from "node:assert/strict";

export const hash=bytes=>createHash("sha256").update(bytes).digest("hex");
export const objectName=i=>"part-"+String(i).padStart(7,"0");
export async function writePart(key,folder,id,part,bytes){
  const nonce=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",key,nonce);
  cipher.setAAD(Buffer.from(id+"/"+part));
  const encrypted=Buffer.concat([cipher.update(bytes),cipher.final()]);
  await writeFile(join(folder,part),Buffer.concat([nonce,cipher.getAuthTag(),encrypted]),{mode:0o600,flag:"wx"});
}
export async function readPart(key,folder,id,part){
  const handle=await open(join(folder,part),constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);
  let bytes;
  try{
    const info=await handle.stat();
    assert.ok(info.isFile() && info.size>=28);
    bytes=await handle.readFile();
  }finally{await handle.close()}
  const decipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12));
  decipher.setAuthTag(bytes.subarray(12,28));
  decipher.setAAD(Buffer.from(id+"/"+part));
  return Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]);
}

export async function each(items,worker){
  let next=0;
  const results=await Promise.allSettled(Array.from({length:6},async()=>{
    for(let i=next++;i<items.length;i=next++)await worker(items[i],i);
  }));
  for(const r of results)if(r.status==="rejected")throw r.reason;
}

// Только локальные файлы. Для повторной проверки не нужны PostgreSQL, S3 или сеть.
export async function inspectArchive(key,folder,id,now=Date.now()){
  const read=part=>readPart(key,folder,id,part);
  const meta=JSON.parse((await read("manifest")).toString());
  assert.equal(meta.format,1);
  assert.ok(Array.isArray(meta.objects));
  assert.equal(hash(await read("database")),meta.databaseHash);
  await each(meta.objects,async(item,i)=>{
    const part=await read(objectName(i));
    assert.equal(hash(part),item.sha);
    if(item.bytes!==null)assert.equal(part.length,Number(item.bytes));
  });
  const marks=(await readdir(folder)).filter(n=>/^(verified|rehearsed)-[0-9a-f-]{36}$/.test(n));
  const proofs=await Promise.all(marks.map(async name=>{
    const proof=JSON.parse((await read(name)).toString());
    assert.ok(Number.isFinite(Date.parse(proof.at)));
    return {...proof,full:name.startsWith("verified-")};
  }));
  const last=proofs.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at)).at(-1)??null;
  const created=Number(id.slice(0,13));
  const ageHours=Math.floor((now-created)/3600000);
  const verified=!!last?.full && last.isolated===0 && Date.parse(last.at)>=created && Date.parse(last.at)<=now;
  return {last,ageHours,objects:meta.objects.length,integrity:true,verified,
    ready:verified && ageHours>=0 && ageHours<24};
}
