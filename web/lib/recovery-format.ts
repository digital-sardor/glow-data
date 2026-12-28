import {createCipheriv,createDecipheriv,randomBytes,createHash,createHmac} from "node:crypto";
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
  assert.ok(Number.isSafeInteger(total) && total>0);
  for(const p of JSON.parse(tables.get("glow.photos")!)){
    if(!p.uploaded_at)continue;
    assert.ok(keys.has(p.object_key));
    if(p.byte_size!=null)assert.equal(keys.get(p.object_key),Number(p.byte_size));
    if(p.thumbnail_prepared_at)assert.ok(keys.has(p.thumbnail_key));
  }
  return entries;
}
function seal(snapshot:unknown,key:Buffer,path:string){
  const iv=randomBytes(12);
  const cipher=createCipheriv("aes-256-gcm",key,iv);
  cipher.setAAD(Buffer.from(path));
  const raw=Buffer.from(JSON.stringify(snapshot));
  assert.ok(raw.length<=maxBytes*2);
  const bytes=Buffer.concat([cipher.update(gzipSync(raw,{level:2})),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),bytes]);
}
function openEnvelope(bytes:Buffer,key:Buffer,path:string):unknown{
  assert.ok(bytes.length>=29 && bytes.length<=maxBytes);
  const decipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12));
  decipher.setAAD(Buffer.from(path));
  decipher.setAuthTag(bytes.subarray(12,28));
  const plain=Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]);
  return JSON.parse(gunzipSync(plain,{maxOutputLength:maxBytes*2}).toString());
}
export function encode(snapshot:Snapshot,key:Buffer,path:string){
  const bytes=seal(snapshot,key,path);
  assert.ok(bytes.length<=maxBytes);
  return bytes;
}
export function decode(bytes:Buffer,key:Buffer,path:string):Snapshot{
  return verify(openEnvelope(bytes,key,path) as Snapshot);
}
function verify(snapshot:Snapshot){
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

type Index = {version:2; date:string; sections:Section[]; chunks:string[]} |
  {version:3; date:string; tables:string[]; chunks:string[]};
const blockKey=(key:Buffer,bytes:Buffer)=>createHmac("sha256",key).update("glow.backup.chunk.v2:").update(bytes).digest("hex");
const validId=(id:string)=>typeof id==="string" && /^[a-f0-9]{64}$/.test(id);
export function chunkIds(root:Buffer,key:Buffer,path:string){
  const index=openEnvelope(root,key,path) as Index|Snapshot;
  if(index.version===1)return [];
  assert.ok(index.version===2 || index.version===3);
  assert.ok(Array.isArray(index.chunks) && index.chunks.length>0 && index.chunks.every(validId));
  if(index.version===2)return index.chunks;
  assert.ok(Array.isArray(index.tables) && index.tables.length>0 && index.tables.every(validId));
  // Retention and mirroring must include the database parts too.
  return [...index.tables,...index.chunks];
}

function unpackChunk(data:Buffer,key:Buffer,id:string){
  assert.ok(validId(id));
  const files=openEnvelope(data,key,"chunk/"+id) as Snapshot["files"];
  assert.ok(Array.isArray(files) && files.length && blockKey(key,Buffer.from(JSON.stringify(files)))===id);
  return files;
}

// Keep the table payloads opaque: parsing row numbers in JS can lose bigint
// precision. Fragments are joined in authenticated manifest order on restore.
const tableUnits=8*1024*1024;
function tableBlock(data:Buffer,key:Buffer,id:string):Section[]{
  assert.ok(validId(id));
  const rows=openEnvelope(data,key,"tables/"+id);
  assert.ok(Array.isArray(rows) && rows.length && blockKey(key,Buffer.from(JSON.stringify(rows)))===id);
  for(const row of rows)assert.ok(typeof row?.section==="string" && typeof row.payload==="string");
  return rows;
}
async function tableParts(sections:Section[],key:Buffer,write:(id:string,b:Buffer)=>Promise<Buffer>){
  const ids:string[]=[];
  let batch:Section[]=[],units=0;
  async function flush(){
    if(!batch.length)return;
    const id=blockKey(key,Buffer.from(JSON.stringify(batch)));
    const encrypted=seal(batch,key,"tables/"+id);
    assert.ok(encrypted.length<=maxBytes);
    tableBlock(await write(id,encrypted),key,id);
    ids.push(id);
    batch=[];units=0;
  }
  for(const {section,payload} of sections){
    if(units+payload.length>tableUnits)await flush();
    for(let start=0;start<payload.length;){
      let end=Math.min(start+tableUnits,payload.length);
      // Never cut a UTF-16 surrogate pair.
      if(end<payload.length && /[\uD800-\uDBFF]/.test(payload[end-1]))end--;
      batch.push({section,payload:payload.slice(start,end)});
      units+=end-start;
      start=end;
      if(start<payload.length)await flush();
    }
    if(!payload.length)batch.push({section,payload});
  }
  await flush();
  return ids;
}

// A bounded encrypted block can be reused by multiple generations. The index is
// published last. All section values remain strings to preserve bigint precision.
export async function pack(snapshot:Snapshot,key:Buffer,path:string,write:(id:string,bytes:Buffer)=>Promise<Buffer>){
  verify(snapshot);
  const chunks:string[]=[];
  let files:Snapshot["files"]=[],size=0;
  async function flush(){
    if(!files.length)return;
    const id=blockKey(key,Buffer.from(JSON.stringify(files)));
    const bytes=seal(files,key,"chunk/"+id);
    assert.ok(bytes.length<=maxBytes);
    unpackChunk(await write(id,bytes),key,id);
    chunks.push(id);
    files=[];size=0;
  }
  for(const file of snapshot.files){
    if(size+file.data.length>16*1024*1024)await flush();
    assert.ok(file.data.length<=maxBytes);
    files.push(file);size+=file.data.length;
  }
  await flush();
  // Escaping can expand the JSON root. Switch formats before materializing
  // a large root, with ample space for escaping and envelope overhead.
  const wide=snapshot.sections.reduce((n,s)=>n+Buffer.byteLength(s.payload),0)>40*1024*1024;
  const index:Index=wide
    ? {version:3,date:snapshot.date,tables:await tableParts(snapshot.sections,key,write),chunks}
    : {version:2,date:snapshot.date,sections:snapshot.sections,chunks};
  const root=seal(index,key,path);
  assert.ok(root.length<=maxBytes);
  return root;
}
// Only the v1 importer adapts the two nullable columns added after 7563e64.
// Keep the archive and its hashes unchanged. Re-emit SQL numbers verbatim
// (including bigint and decimals) instead of rounding through a JS Number.
function upgradeLegacyRows(snapshot:Snapshot):Snapshot {
  const json = JSON as JSON & {rawJSON:(source:string)=>unknown};
  const sections = snapshot.sections.map(section => {
    const field = section.section === "glow.appointments" ? "released_step_id" :
      section.section === "glow.service_courses" ? "request_details" : null;
    if (!field) return section;
    const rows = JSON.parse(section.payload, (_key, value, context?: {source?:string}) => {
      if (typeof value !== "number") return value;
      assert.ok(context?.source, "Lossless JSON support required");
      return json.rawJSON(context.source);
    });
    assert.ok(Array.isArray(rows));
    let changed = false;
    for (const row of rows) {
      assert.ok(row && typeof row === "object" && !Array.isArray(row));
      if (!Object.hasOwn(row, field)) {
        row[field] = null;
        changed = true;
      }
    }
    return changed ? {...section, payload:JSON.stringify(rows)} : section;
  });
  return {...snapshot, sections};
}

export async function unpack(root:Buffer,key:Buffer,path:string,read:(id:string)=>Promise<Buffer>){
  const index=openEnvelope(root,key,path) as Index|Snapshot;
  if(index.version===1)return upgradeLegacyRows(verify(index));
  assert.ok((index.version===2 || index.version===3) && index.chunks.length>0);
  const sections:Section[]=index.version===2 ? index.sections : [];
  if(index.version===3){
    assert.ok(Array.isArray(index.tables) && index.tables.length>0);
    const fragments=new Map<string,string[]>();
    for(const id of index.tables){
      assert.ok(validId(id));
      for(const {section,payload} of tableBlock(await read(id),key,id)){
        const values=fragments.get(section);
        if(values)values.push(payload);
        else fragments.set(section,[payload]);
      }
    }
    for(const [section,parts] of fragments)sections.push({section,payload:parts.join("")});
  }
  const files:Snapshot["files"]=[];
  for(const id of index.chunks){
    assert.ok(validId(id));
    const block=unpackChunk(await read(id),key,id);
    for(const f of block)files.push(f);
  }
  return verify({version:1,date:index.date,sections,files});
}
