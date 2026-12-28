import {directoryRetryDelay,directoryRetries} from "../../lib/directory-retry.mjs";
import {median} from "./statistics.mjs";
// Нагрузка только на пустую одноразовую БД и отдельный локальный процесс.
// Для каждого кабинета используется собственная учебная сессия, вход в замер не входит.
import assert from "node:assert/strict";
import {setTimeout as sleep} from "node:timers/promises";
import {createHash,randomBytes} from "node:crypto";
import {isolatedPanel} from "../../tests/n3-admin-fresh-install.mjs";

assert.notEqual(process.env.DEMO_TARGET,"cloud");
const sessions=[];
const windowMs=10000;
const cold=process.argv.includes("--cold");
const burst=cold || process.argv.includes("--burst");
const history=process.argv.includes("--history");
let changedThrough=0;
let writeMs=0;
let corrections=false;
let launched;
let endpoint;

async function wave(size, interval=windowMs, cap=48, phase="warm"){
  const start=performance.now();
  let pending=0,peak=0,scheduled=0,errors=0,retries=0;
  const times=[],queue=[],total=[];
  const failures={};
  async function worker(){
    while(scheduled<size && !errors){
      const i=scheduled++;
      const target=start+i*interval/size;
      if(target>performance.now()) await sleep(target-performance.now());
      const session=sessions[i];
      const at=performance.now();
      peak=Math.max(peak,++pending);
      const search=i%3;
      const key=["","q=%2F%20003","view=table"][search];
      try {
        const send=()=>fetch(endpoint,{method:"POST",body:JSON.stringify({key}),
          headers:{"content-type":"application/json",cookie:"glow_session="+session.token},
          redirect:"error",signal:AbortSignal.timeout(10000)});
        let response;
        for(let attempt=0;;attempt++){
          try { response=await send(); break; }
          catch(error){
            if (!burst || attempt>=directoryRetries || !["ECONNRESET","UND_ERR_SOCKET"].includes(error.cause?.code)) throw error;
            retries++;
            await sleep(directoryRetryDelay(attempt));
          }
        }
        try{
          assert.equal(response.status,200);
          const data=await response.json();
          assert.equal(data.total,search===1?1:175);
          assert.equal(data.rows.length,search===1?1:50);
          assert.equal(data.contacts.length,0);
          assert.ok(data.rows.every(r=>r[1].startsWith(session.prefix)));
          if (history) {
            assert.equal(data.balance,corrections ? -74000 : -73000);
            assert.equal(data.counts.debt,1);
          }
          if (changedThrough && (cold || (i+1)%10===0)) {
            const edited=data.rows.find(r=>r[1]===session.prefix+(corrections?"003 · Правка":"003"));
            assert.equal(edited?.[6]?.[0],"Серия "+changedThrough);
          }
        }finally{if(!response.bodyUsed)await response.body?.cancel()}
        const end=performance.now();
        times.push(Math.round(end-at));
        // Pair each request with its actual scheduled start. Adding two
        // independently sorted percentiles does not measure user latency.
        total.push(Math.round(end-target));
        queue.push(Math.round(at-target));
      }catch(error){
        errors++;
        // Do not print bodies, credentials, assertions or database errors.
        const code=String(error.cause?.code || error.code || error.name);
        const reason=/^[a-zA-Z0-9_]{1,40}$/.test(code)?code:"other";
        failures[reason]=(failures[reason]??0)+1;
      }finally{pending--}
    }
  }
  await Promise.all(Array.from({length:cap},worker));
  times.sort((a,b)=>a-b);
  queue.sort((a,b)=>a-b);
  total.sort((a,b)=>a-b);
  const wall=Math.round(performance.now()-start);
  const bootMs=phase==="cold" && launched!==undefined ? Math.round(start-launched) : 0;
  const totalP95=total[Math.ceil(total.length*.95)-1];
  console.log(JSON.stringify({size,phase,cap,history,writeMs,bootMs,includingBootP95:bootMs+totalP95,sessions:size,requests:times.length,errors,failures,retries,windowMs:interval,wall,peak,
    perSecond:Math.round(times.length*1000/wall),median:times.length ? median(times) : null,
    p95:times[Math.ceil(times.length*.95)-1],max:times.at(-1),queueP95:queue[Math.ceil(queue.length*.95)-1],totalP95}));
  assert.equal(errors,0);
  assert.equal(times.length,size);
  if (interval===0 && (phase!=="cold" || cold) && process.env.QUEUE_TARGET_MS) {
    const target=Number(process.env.QUEUE_TARGET_MS);
    assert.ok(Number.isFinite(target) && target>0);
    assert.ok(total[Math.ceil(size*.95)-1]<=target,`Queue-inclusive p95 exceeded target (${phase}, ${size})`);
  }
}

await isolatedPanel(async ({app,fixture,start,database})=>{
  assert.match(database,/^aa_test_[a-f0-9]{32}$/);
  const total=1000;
  const digests=[];
  for(let i=1;i<=total;i++){
    const token=randomBytes(32).toString("hex");
    sessions.push({prefix:"Кабинет "+String(i).padStart(4,"0")+" / ",token});
    digests.push(createHash("sha256").update(token).digest("hex"));
  }
  fixture(`
    create temporary table population as select n,gen_random_uuid() as cabinet from generate_series(1,${total}) n;
    insert into glow.cabinets(id) select cabinet from population;
    insert into glow.accounts(cabinet_id,email,password_hash)
      select cabinet,'load-'||n||'@example.test','disabled' from population;
    insert into glow.profiles(cabinet_id,owner_name) select cabinet,'Учебный кабинет' from population;
    insert into glow.clients(cabinet_id,name)
      select cabinet,'Кабинет '||lpad(n::text,4,'0')||' / '||lpad(i::text,3,'0')
      from population cross join generate_series(1,175) i;
    analyze glow.clients;
  `);
  if (history) fixture(`
    with visits as (
      insert into glow.visits(cabinet_id,client_id,visited_on)
        select cabinet_id,id,glow.business_date()-1 from glow.clients where right(name,3)='003'
        returning id,cabinet_id,client_id
    )
    insert into glow.charges(cabinet_id,client_id,visit_id,recorded_on,amount_sum)
      select cabinet_id,client_id,id,glow.business_date()-1,73000 from visits;
    analyze glow.visits;
    analyze glow.charges;
  `);
  fixture(`insert into glow.sessions(digest,account_id,expires_at)
    select d.value,a.id,now()+interval '20 minutes' from unnest(array[${digests.map(v=>`'${v}'`).join(",")}]::text[]) with ordinality d(value,n)
    join glow.accounts a on a.email='load-'||d.n||'@example.test'`);
  endpoint=new URL("/api/clients/page",await start({standalone:true,onSpawn:cold ? ()=>{launched=performance.now()} : undefined}));
  assert.equal(endpoint.hostname,"127.0.0.1");
  assert.equal(endpoint.protocol,"http:");
  if(cold){
    const size=Number(process.env.QUEUE_SIZE || 1000);
    assert.ok([500,1000].includes(size));
    const limit=process.argv.includes("--simultaneous") ? size : 48;
    await wave(size,0,limit,"cold");
    for (const iteration of [1,2]){
      changedThrough=iteration;
      const started=performance.now();
      corrections=history && iteration===2;
      if (corrections) {
        fixture(`with edited as (
          update glow.clients set tags=array['Серия ${iteration}'],name=name||' · Правка'
          where right(name,3)='003' returning cabinet_id,id
        )
        insert into glow.charges(cabinet_id,client_id,amount_sum,note)
          select cabinet_id,id,1000,'Учебная корректировка' from edited`);
      } else {
        fixture(`update glow.clients set tags=array['Серия ${iteration}'] where right(name,3)='003'`);
      }
      writeMs=Math.round(performance.now()-started);
      await wave(size,0,limit,corrections?"rename-and-charge":"changed");
    }
    return;
  }
  if(burst){
    // Keep the cold wave in the report, including all initial cache misses.
    await wave(total,0,48,"cold");
    for(const size of [500,1000])await wave(size,0);
    for(const size of [500,1000])await wave(size,0,size);
    // Invalidate one in ten cabinets, then check that the updated row
    // reaches its owner in the same wave as the unchanged responses.
    for(const size of [500,1000]) {
      changedThrough=size;
      fixture(`update glow.clients c set tags=array['Серия ${size}'] from glow.accounts a
        where a.cabinet_id=c.cabinet_id and a.email like 'load-%@example.test'
          and split_part(split_part(a.email,'-',2),'@',1)::int % 10=0
          and right(c.name,3)='003'`);
      await wave(size,0,48,"mixed");
    }
    return;
  }
  for(const size of [100,500,1000])await wave(size,windowMs,48,"paced");
  // Одновременная постановка в очередь, без превышения лимита активных запросов.
  for(const size of [100,500,1000])await wave(size,0);
});
