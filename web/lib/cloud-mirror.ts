import {mirrorHealthy} from "./mirror-policy";
import postgres from "postgres";
import {unpack,digest,inventory,type Snapshot} from "./recovery-format";

export function mirrorConnection(){
  const url=new URL(process.env.GD_MIRROR_URL??"");
  if(!/^gd_mirror\.[a-z]{20}$/.test(url.username) || !url.hostname.endsWith(".pooler.supabase.com") ||
     url.username.endsWith(".omvegxoyyvfyorehybag")) throw Error("Invalid secondary");
  return postgres(url.href,{max:1,ssl:"require",prepare:false,connect_timeout:10,onnotice(){}});
}

export async function replicate(path:string,data:Buffer,night:boolean,chunkIds:string[],read:(id:string)=>Promise<Buffer>){
  const db=mirrorConnection();
  try{
    const sha=digest(data);
    await db.begin(async sql=>{
      for (const id of new Set(chunkIds)){
        const block=await read(id);
        await sql`select gd_vault.store_chunk(${id},${block}::bytea,${digest(block)})`;
        const [copy]=await sql`select gd_vault.fetch_chunk(${id}) as data`;
        if(!copy?.data || digest(copy.data)!==digest(block))throw Error("Mirror part mismatch");
      }
      await sql`select gd_vault.store(${path},${data}::bytea,${sha})`;
      await sql`select gd_vault.attach_chunks(${path},${chunkIds}::text[])`;
      const [file]=await sql`select * from gd_vault.read_copy(${path})`;
      if(!file || file.sha!==sha || digest(file.body)!==sha || file.path!==path)throw Error("Mirror mismatch");
      await sql`select gd_vault.confirm(${path},${sha})`;
      if(night)await sql`select gd_vault.mark_night(${path})`;
    });
  }finally{await db.end({timeout:2})}
}

export async function mirrorState(){
  const db=mirrorConnection();
  try{
    const [r]=await db`select gd_vault.status() as s, gd_vault.last_integrity() as audit`;
    const {copies,age,nightAge,restored}=r.s;
    const automatic=Number.isInteger(nightAge)&&nightAge>=0&&nightAge<2160;
    return {ok:mirrorHealthy({copies,age,nightAge,auditOk:r.audit?.ok,auditAge:r.audit?.age,headroom:r.audit?.headroom}),copies,age,nightAge,automatic,restored};
  }finally{await db.end({timeout:2})}
}

// Only available during the initial exercise. PostgreSQL refuses a second import.
async function restoreFiles(saved:Snapshot){
  const token=process.env.GD_DR_GATE, key=process.env.GD_DR_PUBLIC_KEY;
  if(!token || !key)throw Error("Import window closed");
  const project=new URL(process.env.GD_MIRROR_URL!).username.split(".")[1];
  const entries=inventory(saved.sections);
  let cursor=0,failed=false,verified=0;
  await Promise.all(Array.from({length:10},async()=>{
    while(!failed && cursor<entries.length){
      const i=cursor++,file=saved.files[i],entry=entries[i];
      const url="https://"+project+".supabase.co/storage/v1/object/";
      const path="demo-photos/"+entry.name;
      const headers={apikey:key,"x-gd-restore":token};
      try{
        for(let attempt=0;attempt<3;attempt++){
          try{
            const upload=await fetch(url+path,{method:"POST",headers:{...headers,"Content-Type":entry.type??"application/octet-stream","x-upsert":"false"},
              body:new Uint8Array(Buffer.from(file.data,"base64")),signal:AbortSignal.timeout(12000),redirect:"error"});
            await upload.body?.cancel();
            if(!upload.ok && ![400,409].includes(upload.status))throw Error();
            const read=await fetch(url+"authenticated/"+path,{headers,cache:"no-store",signal:AbortSignal.timeout(12000),redirect:"error"});
            if(!read.ok || digest(Buffer.from(await read.arrayBuffer()))!==file.sha256)throw Error();
            verified++;
            break;
          }catch{if(attempt===2)throw Error()}
        }
      }catch{failed=true}
    }
  }));
  if(failed || verified!==entries.length)throw Error("Object verification failed");
  return verified;
}

export async function drill(key:Buffer,importOnce:boolean){
  const db=mirrorConnection();
  let stage="mirror-read";
  try{
    const [file]=await db`select * from gd_vault.read_copy(null)`;
    if(!file || digest(file.body)!==file.sha)throw Error();
    const saved=await unpack(file.body,key,file.path,async id=>(await db`select gd_vault.fetch_chunk(${id}) as data`)[0].data);
    const index=inventory(saved.sections);
    const rows=Object.fromEntries(saved.sections.map(s=>[s.section,s.payload]));
    const links=new Set<string>();
    for(const p of JSON.parse(rows["glow.photos"])){
      links.add(p.object_key);links.add(p.thumbnail_key);links.add("incoming/"+p.object_key);
    }
    const known=new Set(index.flatMap((e,i)=>links.has(e.name)?[saved.files[i].sha256]:[]));
    const extra=index.flatMap((e,i)=>links.has(e.name)?[]:[saved.files[i].sha256]);
    const fixtureFiles=extra.filter(hash=>[
      "966650bb24e26fc644cc0aa53463fcebead3003e103ba9973cc8b83474da6b73",
      "6c4d8524bef3d53a5f9de9d86c431d47a3cf81b300fadc97b5dc3fac50dfba4c"
    ].includes(hash)).length;
    const counts={fixtureFiles,unlinked:extra.length,uniqueUnlinked:new Set(extra).size,duplicatesOfLinked:extra.filter(h=>known.has(h)).length};
    if(!importOnce)return {ok:true,files:index.length,...counts,...await db`select gd_vault.status() as s`.then(r=>r[0].s)};
    stage="mirror-files";
    const files=await restoreFiles(saved);
    stage="mirror-database";
    const [result]=await db`select gd_vault.restore_once(${file.path},${file.sha},${JSON.stringify(rows)}::text::jsonb) as report`;
    return {ok:true,...result.report,files,...counts};
  }catch(e){
    const code=(e as {code?:string}).code;
    return {ok:false,stage,code:code && /^[0-9A-Z]{5}$/.test(code)?code:undefined};
  }finally{await db.end({timeout:2})}
}
