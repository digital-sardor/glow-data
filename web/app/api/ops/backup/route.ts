import {timingSafeEqual,randomUUID} from "node:crypto";
import {get,list,put,del} from "@vercel/blob";
import {GetObjectCommand,S3Client} from "@aws-sdk/client-s3";
import postgres from "postgres";
import {requiresNewSnapshot} from "../../../../lib/mirror-policy";
import {replicate,drill} from "../../../../lib/cloud-mirror";
import {unpack,pack,chunkIds,digest,inventory,maxBytes,type Section,type Snapshot} from "../../../../lib/recovery-format";

export const dynamic="force-dynamic";
export const maxDuration=300;
const prefix="glow/v1/";
const day=86400000;
const reply=(body:object,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Robots-Tag":"noindex"}});
const auth=(value:string|null)=>{
  const secret=process.env.CRON_SECRET;
  if(!secret || secret.length<32 || !value)return false;
  const want=Buffer.from("Bearer "+secret),got=Buffer.from(value);
  return want.length===got.length && timingSafeEqual(want,got);
};

async function collect(sections:Section[]){
  const entries=inventory(sections);
  const env=process.env;
  if(env.PHOTO_BUCKET!=="demo-photos" || !env.PHOTO_ENDPOINT?.startsWith("https://") || !env.PHOTO_ACCESS_KEY || !env.PHOTO_SECRET_KEY)throw Error();
  const s3=new S3Client({endpoint:env.PHOTO_ENDPOINT,region:env.PHOTO_REGION,forcePathStyle:true,maxAttempts:3,
    credentials:{accessKeyId:env.PHOTO_ACCESS_KEY,secretAccessKey:env.PHOTO_SECRET_KEY}});
  const files:Snapshot["files"]=[];
  let next=0,failed=false;
  try{
    await Promise.all(Array.from({length:10},async()=>{
      while(!failed && next<entries.length){
        const i=next++,entry=entries[i];
        try{
          const r=await s3.send(new GetObjectCommand({Bucket:env.PHOTO_BUCKET,Key:entry.name}),{abortSignal:AbortSignal.timeout(20000)});
          if(r.ContentLength!==Number(entry.size) || !r.Body)throw Error();
          const bytes=Buffer.from(await r.Body.transformToByteArray());
          if(bytes.length!==Number(entry.size))throw Error();
          files[i]={sha256:digest(bytes),data:bytes.toString("base64")};
        }catch{failed=true}
      }
    }));
    if(failed)throw Error();
    return files;
  }finally{s3.destroy()}
}

const partPrefix="glow/parts/";
const budget=850000000;

async function fetchBytes(path:string){
  const item=await get(path,{access:"private",useCache:false});
  if(item?.statusCode!==200)throw Error("Missing backup part");
  return Buffer.from(await new Response(item.stream).arrayBuffer());
}
const readPart=(id:string)=>fetchBytes(partPrefix+id);
const isPart=(path:string)=>/^glow\/parts\/[a-f0-9]{64}$/.test(path);

export async function GET(request:Request){
  if(!auth(request.headers.get("authorization")))return reply({ok:false},401);
  let stage="config";
  const env=process.env;
  if(!env.GD_RECOVERY_KEY?.match(/^[a-f0-9]{64}$/))return reply({ok:false,stage},503);
  const key=Buffer.from(env.GD_RECOVERY_KEY,"hex");
  const mode=new URL(request.url).searchParams.get("mode");
  const night=mode===null && request.headers.get("user-agent")?.startsWith("vercel-cron/")===true;
  if(mode==="drill" || mode==="mirror"){
    try{
      const result=await drill(key,mode==="drill");
      return reply(result,result.ok?200:503);
    }catch{return reply({ok:false,stage:"mirror-connect"},503)}
  }
  if(!env.GD_SNAPSHOT_URL || !env.BLOB_READ_WRITE_TOKEN)return reply({ok:false,stage},503);
  const db=postgres(env.GD_SNAPSHOT_URL,{ssl:"require",prepare:false,max:1,connect_timeout:12,onnotice(){}});
  try{
    stage="list";
    const {blobs,hasMore}=await list({prefix,limit:1000});
    if(hasMore)throw Error();
    const history=blobs.filter(b=>/^glow\/v1\/\d{13}-[a-f0-9-]{36}\.enc$/.test(b.pathname))
      .sort((a,b)=>b.uploadedAt.getTime()-a.uploadedAt.getTime());
    const prev=history[0];
    if(mode==="status"){
      const age=prev?Math.floor((Date.now()-prev.uploadedAt.getTime())/3600000):null;
      const proof=prev && (await list({prefix:prev.pathname+".verified",limit:1})).blobs[0];
      const rehearsed=!!proof && proof.pathname===prev.pathname+".verified";
      return reply({ok:rehearsed && age!==null && age>=0 && age<36,ageHours:age,count:history.length,rehearsed});
    }
    const verified=new Set(blobs.filter(b=>b.pathname.endsWith(".verified")).map(b=>b.pathname.slice(0,-9)));
    const reuse=mode==="verify" || (prev && verified.has(prev.pathname) && !requiresNewSnapshot(night,Date.now()-prev.uploadedAt.getTime()));
    let path=prev?.pathname,expected:string|undefined;
    let occupied=blobs.reduce((n,b)=>n+b.size,0);
    if(!reuse){
      // Never sacrifice the two newest verified generations for a new upload.
      // Purge expired files before the capacity check, even after a failed run.
      stage="retention";
      const protect=new Set([...history.slice(0,2),...history.filter(b=>verified.has(b.pathname)).slice(0,2)].map(b=>b.pathname));
      const expired=history.filter(b=>!protect.has(b.pathname) && Date.now()-b.uploadedAt.getTime()>14*day);
      const names=new Set(expired.flatMap(b=>[b.pathname,b.pathname+".verified"]));
      const parts=await list({prefix:partPrefix,limit:1000});
      if(parts.hasMore)throw Error("Part catalogue capacity");
      const existing=new Set(parts.blobs.map(b=>b.pathname));
      const live=new Set<string>();
      for(const item of history){
        if(names.has(item.pathname))continue;
        const root=await fetchBytes(item.pathname);
        for(const id of chunkIds(root,key,item.pathname))live.add(partPrefix+id);
      }
      const unused=parts.blobs.filter(b=>isPart(b.pathname)&&!live.has(b.pathname)&&Date.now()-b.uploadedAt.getTime()>14*day);
      const remove=blobs.filter(b=>names.has(b.pathname));
      if(remove.length)await del(remove.map(b=>b.url));
      if(unused.length)await del(unused.map(b=>b.url));
      for(const part of unused)existing.delete(part.pathname);
      occupied+=parts.blobs.reduce((sum,b)=>sum+b.size,0)-[...unused,...remove].reduce((sum,b)=>sum+b.size,0);
      stage="snapshot";
      const sections=await db<Section[]>`select section,payload from gd_ops.snapshot_v1()`;
      stage="files";
      const files=await collect(sections);
      stage="encrypt";
      path=prefix+Date.now()+"-"+randomUUID()+".enc";
      const body=await pack({version:1,date:new Date().toISOString(),sections,files},key,path,async(id,block)=>{
        const target=partPrefix+id;
        if(!existing.has(target)){
          if(occupied+block.length>budget)throw Error("Archive capacity");
          await put(target,block,{access:"private",contentType:"application/octet-stream",addRandomSuffix:false,multipart:true});
          existing.add(target);occupied+=block.length;
        }
        return readPart(id);
      });
      if(body.length>maxBytes || occupied+body.length+1024>budget)throw Error("Archive capacity");
      expected=digest(body);
      stage="store";
      await put(path,body,{access:"private",contentType:"application/octet-stream",addRandomSuffix:false,multipart:true});
    }
    stage="readback";
    if(!path)throw Error();
    const copy=await get(path,{access:"private",useCache:false});
    if(copy?.statusCode!==200)throw Error();
    const data=Buffer.from(await new Response(copy.stream).arrayBuffer());
    if(expected && expected!==digest(data))throw Error();
    stage="decrypt";
    const saved=await unpack(data,key,path,readPart);
    stage="rehearsal";
    const payload=JSON.stringify(Object.fromEntries(saved.sections.map(s=>[s.section,s.payload])));
    const [result]=await db`select gd_ops.rehearse_v1(${payload}::text::jsonb) as report`;
    const report=result?.report;
    if(!report || report.tables<8 || report.differences!==0 || report.dangling!==0 || report.links<1)throw Error();
    stage="proof";
    if(!blobs.some(b=>b.pathname===path+".verified")){
      await put(path+".verified",JSON.stringify({time:new Date().toISOString(),digest:digest(data)}),
        {access:"private",contentType:"application/json",addRandomSuffix:false});
    }
    // A secondary outage must not invalidate a successfully verified primary.
    stage="mirror";
    const blocks=chunkIds(data,key,path);
    await replicate(path,data,night && !reuse,blocks,readPart);
    return reply({ok:true,created:!reuse,date:saved.date,bytes:data.length,parts:blocks.length,files:saved.files.length,
      tables:report.tables,rows:report.rows,links:report.links,differences:report.differences,dangling:report.dangling});
  }catch{return reply({ok:false,stage},503)}
  finally{await db.end({timeout:2}).catch(()=>{})}
}
