import {createHash} from "node:crypto";
import {db, validationDb} from "./db.ts";
import {searchKey} from "./translit.ts";
import {nameDetails} from "./client-choice.ts";
import {packClients} from "./client-list.ts";
import {summarize} from "./client-metrics.ts";
import {rememberDirectory} from "./directory-cache.mjs";

// Only authenticated digests are sent to the database. No caller chooses a cabinet.
async function validate(digests){
  const sql=validationDb();
  const rows=await sql`select ticket from glow.directory_tickets(${digests}::text[]) order by position_no`;
  return rows.map(x=>x.ticket);
}

function decode(bytes){
  let input;
  try{input=JSON.parse(bytes.toString("utf8"))}catch{return null}
  if(typeof input?.key!=="string" || input.selecting || input.preview ||
    Object.keys(input).some(k=>!["key","offset","revision","selecting"].includes(k)))return null;
  if(input.offset!==undefined && (!Number.isInteger(input.offset)||input.offset<0||input.offset>10000000))return null;
  if(input.offset && !input.revision)return null;
  if(input.revision!==undefined && (typeof input.revision!=="string" || !input.revision.startsWith("idx-")))return null;
  const p=new URLSearchParams(input.key);
  if(p.getAll("view").length>1||p.getAll("q").length>1||[...p.keys()].some(k=>k!=="view"&&k!=="q") || !["list","table"].includes(p.get("view")??"list"))return null;
  const q=(p.get("q")??"").trim();
  const canonical=new URLSearchParams();
  const table=p.get("view")==="table";
  if(table)canonical.set("view","table");
  if(q)canonical.set("q",q);
  return {...input,key:canonical.toString(),table,q:q.toLowerCase()};
}

function matches(q){
  if(!q)return ()=>true;
  const digits=q.replace(/\D/g,""),latin=searchKey(q),numeric=/^\d+$/.test(q);
  const simple=/^[0-9 /.-]+$/.test(q);
  return (name,phone,tags)=>{
    if((simple?name:name.toLowerCase()).includes(q))return true;
    if(digits.length>=3 && phone){
      const n=phone.replace(/\D/g,"");
      if((n.length===9&&!phone.trim().startsWith("+")?"998"+n:n).includes(digits))return true;
    }
    if(numeric)return !!tags && tags.join(",").includes(q);
    // If transliteration cannot create a numeric/punctuation match,
    // avoid a full character-by-character conversion.
    if(simple && !tags && !/\s\s|[^\S ]|[ъь'ʻʼ‘’`]/i.test(name))return false;
    return tags?.some(s=>s.toLowerCase().includes(q)) || !!latin && searchKey(name).includes(latin);
  };
}

const empty={notes:"",created:null,visits:0,first:null,last:null,revenue:"0",balance:"0",
  services:[],nextDay:null,nextTime:null,nextService:null,lastService:null,planName:null,
  planDone:null,planTotal:null,agreementNote:null,agreementFrom:null,agreementTo:null,
  agreementsOpen:0,photoBefore:null,photoAfter:null,photoDay:null,photoAngle:null,photos:0,
  pinned:null,avatarPhoto:null,avatarHash:null,photoBeforeHash:null,photoAfterHash:null};
// Keep the default suffix in sync with the canonical row encoding.
const plain=packClients([summarize({...empty,phone:"",source:"",contraindications:"",birthday:null,tags:[],channel:""},'2000-01-01')])[0];
const suffix=","+JSON.stringify(plain.slice(2)).slice(1);
function page({ticket,day,cards,facts,total},input){
  const key=input.key;
  const revision="idx-"+createHash("sha256").update(ticket).update(key).digest("hex").slice(0,28);
  const append=!!input.offset && input.revision===revision;
  const start=append?input.offset:0;
  const [events,extras]=JSON.parse(facts);
  const clients=cards.slice(1).split("\x1f");
  const fields=new Map(extras?.map(([id,...values])=>[id,values]));
  if (clients.length < total) {
    // The first page omits names of offscreen clients. Include every
    // offscreen fact in the totals without materializing unused rows.
    const unseen=new Set([...events,...(extras??[])].map(row=>row[0]));
    for(const c of clients)unseen.delete(c.slice(0,36));
    for(const id of unseen)clients.push(id);
  }
  const details=cards[0]==="0" ? nameDetails(clients.map(value=>{
    const id=value.slice(0,36);
    return {id,name:value.slice(36),tail:(fields.get(id)?.[0]??"").replace(/\D/g,"").slice(-4)};
  })) : null;
  const labels=new Set();
  const history=new Map(events.map(([id,visits,first,last,revenue,balance,services,lastService])=>{
    for(const service of services??[])labels.add(service);
    return [id,{visits,first,last,revenue,balance,services:services??[],lastService}];
  }));
  const counts={all:0,new:0,regular:0,due:0,lost:0,course:0,debt:0,advance:0,booked:0,birthday:0};
  const sources=new Set(),found=matches(input.q),rows=[];
  let balance=0;
  for(const card of clients){
    const id=card.slice(0,36),name=card.slice(36),extra=fields.get(id);
    sources.add(extra?.[1]||"Не указан");
    if(input.q && !found(name,extra?.[0],extra?.[4]))continue;
    const index=counts.all++,visible=index>=start && rows.length<50;
    const record=history.get(id);
    if(!visible&&!extra?.[3]&&!record)continue;
    if(!record && !extra && !details){
      rows.push(JSON.stringify([id,name]).slice(0,-1)+suffix);
      continue;
    }
    const [phone,source,contraindications,birthday,tags,channel]=extra??["","","",null,[],""];
    const row=summarize({...empty,...record,id,name,phone,source,contraindications,birthday,tags,channel,detail:details?.get(id)},day);
    if(row.status!=="new" || row.first!==null)counts[row.status]++;
    if(row.birthdayIn!==null && row.birthdayIn<=14)counts.birthday++;
    const net=Number(row.balance);
    balance+=net;
    if(net<0)counts.debt++;
    if(net>0)counts.advance++;
    if(visible)rows.push(JSON.stringify(packClients([row])[0]));
  }
  if (counts.all < total && !input.q) {
    counts.all=total;
    sources.add("Не указан");
  }
  const header=JSON.stringify({key,revision,append,selecting:false,counts,total:counts.all,balance,
    sizes:counts.all?{"":counts.all}:{},preview:[],contacts:[],options:{sources:[...sources].sort((a,b)=>a.localeCompare(b,"ru")),services:[...labels].sort((a,b)=>a.localeCompare(b,"ru"))}});
  return header.slice(0,-1)+',"rows":['+rows.join(",")+"]}";
}

let pending;
async function flush(batch){
  if(batch===pending)pending=null;
  try{
    const sql=db();
    const data=await sql`select * from glow.directory_inputs(${batch.map(x=>x.key.fingerprint)}::text[],${batch.map(x=>x.input.table)}::boolean[],${batch.map(x=>!x.input.q&&!x.input.offset)}::boolean[])`;
    const byPosition=new Map();
    for (const row of data) {
      const n=Number(row.position_no);
      if(!Number.isInteger(n)||n<1||n>batch.length||byPosition.has(n))throw Error("Unexpected directory position");
      byPosition.set(n,row);
    }
    batch.forEach(({key,input,resolve},i)=>{
      const value=byPosition.get(i+1);
      if(!value)return resolve(null);
      const body=page(value,input);
      if(!input.offset && !input.revision)rememberDirectory(key,value.ticket,body,validate);
      resolve(body);
    });
  }catch(err){
    console.error("Directory batch",err.code??err.name);
    for(const item of batch)item.resolve(null);
  }
}
export function firstDirectory(key,bytes){
  if(!key || !process.env.APP_DATABASE_URL || process.env.GLOW_DISABLE_DIRECTORY_INDEX==="1")return null;
  const input=decode(bytes);
  if(!input)return null;
  return new Promise(resolve=>{
    if(!pending){
      const batch=pending=[];
      batch.timer=setTimeout(()=>flush(batch),1);
    }
    pending.push({key,input,resolve});
    if(pending.length >= 16){
      clearTimeout(pending.timer);
      void flush(pending);
    }
  });
}
