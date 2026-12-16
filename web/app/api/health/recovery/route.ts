import {mirrorState} from "../../../../lib/cloud-mirror";
export const dynamic="force-dynamic";
let cached:{until:number;value:Promise<boolean>}|undefined;
export async function GET(){
  if(!cached || cached.until<=Date.now()){
    const entry={until:Date.now()+15000,value:mirrorState().then(s=>s.ok,()=>false)};
    cached=entry;
    void entry.value.then(ok=>{entry.until=Date.now()+(ok?60000:3000)});
  }
  const ok=await cached.value;
  return Response.json({ok},{status:ok?200:503,headers:{"Cache-Control":"no-store","X-Robots-Tag":"noindex"}});
}
