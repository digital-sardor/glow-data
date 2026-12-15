// Нагрузка только на пустую одноразовую БД и отдельный локальный процесс.
// Для каждого кабинета используется собственная учебная сессия, вход в замер не входит.
import assert from "node:assert/strict";
import {setTimeout as sleep} from "node:timers/promises";
import {createHash,randomBytes} from "node:crypto";
import {isolatedPanel} from "../../tests/n3-admin-fresh-install.mjs";

assert.notEqual(process.env.DEMO_TARGET,"cloud");
const sessions=[];
const windowMs=10000,cap=48;
let endpoint;

async function wave(size, interval=windowMs){
  const start=performance.now();
  let pending=0,peak=0,scheduled=0,errors=0;
  const times=[],queue=[];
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
        const response=await fetch(endpoint,{method:"POST",body:JSON.stringify({key}),
          headers:{"content-type":"application/json",cookie:"glow_session="+session.token},
          redirect:"error",signal:AbortSignal.timeout(10000)});
        try{
          assert.equal(response.status,200);
          const data=await response.json();
          assert.equal(data.total,search===1?1:175);
          assert.equal(data.rows.length,search===1?1:50);
          assert.equal(data.contacts.length,0);
          assert.ok(data.rows.every(r=>r[1].startsWith(session.prefix)));
        }finally{if(!response.bodyUsed)await response.body?.cancel()}
        times.push(Math.round(performance.now()-at));
        queue.push(Math.round(at-target));
      }catch{errors++}finally{pending--}
    }
  }
  await Promise.all(Array.from({length:cap},worker));
  times.sort((a,b)=>a-b);
  queue.sort((a,b)=>a-b);
  const wall=Math.round(performance.now()-start);
  console.log(JSON.stringify({size,sessions:size,requests:times.length,errors,windowMs:interval,wall,peak,
    perSecond:Math.round(times.length*1000/wall),median:times[Math.ceil(times.length*.5)-1],
    p95:times[Math.ceil(times.length*.95)-1],max:times.at(-1),queueP95:queue[Math.ceil(queue.length*.95)-1]}));
  assert.equal(errors,0);
  assert.equal(times.length,size);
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
  await app`insert into glow.sessions(digest,account_id,expires_at)
    select d.value,a.id,now()+interval '20 minutes' from unnest(${digests}::text[]) with ordinality d(value,n)
    join glow.accounts a on a.email='load-'||d.n||'@example.test'`;
  endpoint=new URL("/api/clients/page",await start());
  assert.equal(endpoint.hostname,"127.0.0.1");
  assert.equal(endpoint.protocol,"http:");
  for(const size of [100,500,1000])await wave(size);
  // Одновременная постановка в очередь, без превышения лимита активных запросов.
  for(const size of [100,500,1000])await wave(size,0);
});
