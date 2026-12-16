import {createCipheriv,createDecipheriv,randomBytes,createHash} from "node:crypto";
import {gzipSync,gunzipSync} from "node:zlib";
import assert from "node:assert/strict";

export type Section={section:string;payload:string};
export type FileEntry={name:string;size:string;type:string|null};
export type Snapshot={version:1;date:string;sections:Section[];files:{sha256:string;data:string}[]};
export const digest=(bytes:Buffer)=>createHash("sha256").update(bytes).digest("hex");
export const maxBytes=64*1024*1024;

export function inventory(sections:Section[]){
  const tables=new Map(sections.map(s=>[s.section,s.payload]));
  assert.equal(tables.size,sections.length);
  for(const key of ["glow.clients","glow.photos","glow.visits","glow.charges","glow.payments","glow.stock_movements","admin.flags","admin.cabinet_notes","files","sequences"])assert.ok(tables.has(key));
  const entries:FileEntry[]=JSON.parse(tables.get("files")!);
  const keys=new Map(entries.map(e=>[e.name,Number(e.size)]));
  assert.equal(keys.size,entries.length);
  let total=0;
  for(const e of entries){
    assert.match(e.name,/^(incoming\/)?[0-9a-f-]{36}$/);
    assert.ok(Number.isSafeInteger(Number(e.size)) && Number(e.size)>0);
    total+=Number(e.size);
  }
  assert.ok(total>0 && total<=maxBytes);
  for(const p of JSON.parse(tables.get("glow.photos")!)){
    if(!p.uploaded_at)continue;
    assert.ok(keys.has(p.object_key));
    if(p.byte_size!=null)assert.equal(keys.get(p.object_key),Number(p.byte_size));
    if(p.thumbnail_prepared_at)assert.ok(keys.has(p.thumbnail_key));
  }
  return entries;
}
export function encode(snapshot:Snapshot,key:Buffer,path:string){
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",key,iv);
  cipher.setAAD(Buffer.from(path));
  const raw=Buffer.from(JSON.stringify(snapshot));
  assert.ok(raw.length<=maxBytes*2);
  const bytes=Buffer.concat([cipher.update(gzipSync(raw,{level:2})),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),bytes]);
}
export function decode(bytes:Buffer,key:Buffer,path:string):Snapshot{
  const decipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12));
  decipher.setAAD(Buffer.from(path));
  decipher.setAuthTag(bytes.subarray(12,28));
  const plain=Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]);
  const snapshot:Snapshot=JSON.parse(gunzipSync(plain,{maxOutputLength:maxBytes*2}).toString());
  assert.equal(snapshot.version,1);
  const entries=inventory(snapshot.sections);
  assert.equal(entries.length,snapshot.files.length);
  for(const [i,entry] of entries.entries()){
    const data=Buffer.from(snapshot.files[i].data,"base64");
    assert.equal(data.length,Number(entry.size));
    assert.equal(digest(data),snapshot.files[i].sha256);
  }
  return snapshot;
}
