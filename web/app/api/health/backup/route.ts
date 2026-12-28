import {list} from "@vercel/blob";

// No file names, times, sizes or IDs are sent to the caller.
export const dynamic="force-dynamic";
let cached: {until:number; value:Promise<boolean>} | undefined;

async function check(){
  try{
    const {blobs,hasMore}=await list({prefix:"glow/v1/",limit:100,abortSignal:AbortSignal.timeout(6000)});
    if(hasMore)return false;
    const parts=await list({prefix:"glow/parts/",limit:1000,abortSignal:AbortSignal.timeout(6000)});
    if(parts.hasMore || [...blobs,...parts.blobs].reduce((sum,b)=>sum+b.size,0)>850000000-64*1024*1024)return false;
    const names=new Set(blobs.map(b=>b.pathname));
    return blobs.slice().sort((a,b)=>b.uploadedAt.getTime()-a.uploadedAt.getTime()).filter(b=>b.pathname.endsWith(".enc")).slice(0,1).some(b=>{
      const age=Date.now()-b.uploadedAt.getTime();
      return /^glow\/v1\/\d{13}-[a-f0-9-]{36}\.enc$/.test(b.pathname) &&
        b.size>28 && age>=0 && age<36*3600000 && names.has(b.pathname+".verified");
    });
  }catch{return false}
}

export async function GET(){
  if(!cached || cached.until<=Date.now()){
    const entry={until:Date.now()+10000,value:check()};
    cached=entry;
    void entry.value.then(ok=>{entry.until=Date.now()+(ok?60000:2000)});
  }
  const ok=await cached.value;
  return Response.json({ok},{status:ok?200:503,headers:{"Cache-Control":"no-store",
    "Vercel-CDN-Cache-Control":ok?"public, max-age=60":"no-store","X-Robots-Tag":"noindex"}});
}
