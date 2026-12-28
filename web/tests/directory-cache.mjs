// Disposable database only. Verify content and authorization across requests,
// including invalidation on a different application connection.
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { request } from "node:http";

await isolatedPanel(async ({app,fixture,start})=>{
  const users=Array.from({length:2},(_,i)=>{
    const id=randomUUID(), token=randomBytes(32).toString("hex");
    const digest=createHash("sha256").update(token).digest("hex");
    fixture(`with c as (insert into glow.cabinets(id) values('${id}') returning id),
      a as (insert into glow.accounts(cabinet_id,email,password_hash) select id,'${i}@example.test','disabled' from c returning id)
      insert into glow.sessions(digest,account_id,expires_at) select '${digest}',id,now()+interval '20 minutes' from a;
      insert into glow.cabinet_prefs(cabinet_id,key,value) values('${id}','cabinet-tier','pro');
      insert into glow.clients(cabinet_id,name) values('${id}','Карточка ${i}');`);
    return {id,token,digest};
  });
  const url=new URL("/api/clients/page",await start({standalone:true}));
  const [a,b]=users;
  const ticket=async u=>(await app`select glow.directory_ticket(${u.digest}) as value`)[0].value;
  const read=async (u,key="",status=200)=>{
    const res=await fetch(url,{method:"POST",headers:{"content-type":"application/json",cookie:"glow_session="+u.token},
      body:JSON.stringify({key}),redirect:"error"});
    assert.equal(res.status,status);
    assert.equal(res.headers.get("cache-control"),"private, no-store");
    const result=await res.json();
    if(status!==200)assert.equal(result,null);
    return result;
  };
  const title=async u=>(await read(u)).rows[0][1];
  for(let i=0;i<3;i++){
    assert.deepEqual(await Promise.all([title(a),title(b)]),["Карточка 0","Карточка 1"]);
  }
  const old=await ticket(a), other=await ticket(b);
  assert.ok(old && other && other!==old);
  fixture(`begin; update glow.clients set name='Отмена' where cabinet_id='${a.id}';rollback;`);
  assert.equal(await ticket(a),old);
  fixture(`update glow.clients set name='Изменено' where cabinet_id='${a.id}'`);
  assert.notEqual(await ticket(a),old);
  assert.equal(await ticket(b),other);
  assert.deepEqual(await Promise.all([title(b),title(a)]),["Карточка 1","Изменено"]);
  assert.equal((await read(a,"q=Изменено")).total,1);
  assert.equal((await read(a,"q=Другое")).total,0);
  await read(a,"view=table");await read(a,"view=table");
  fixture(`insert into admin.flags(feature,enabled) values('clientViews',false)`);
  await read(a,"view=table",404);
  fixture(`delete from admin.flags where feature='clientViews'`);
  await read(a,"view=table");
  fixture(`insert into admin.blocks(cabinet_id,blocked) values('${a.id}',true)`);
  await read(a,"view=table",404);
  assert.equal(await title(b),"Карточка 1");
  fixture(`delete from admin.blocks where cabinet_id='${a.id}'`);
  await title(a);
  fixture(`update glow.sessions set expires_at=now()-interval '1 second' where digest='${a.digest}'`);
  await read(a,"",404);
  await title(b);
  // A fragmented body must still reach the regular route intact.
  await new Promise((resolve,reject)=>{
    const body=JSON.stringify({key:"q=Карточка"});
    const req=request(url,{method:"POST",headers:{cookie:"glow_session="+b.token,
      "content-type":"application/json","content-length":Buffer.byteLength(body)}},res=>{
      let raw="";res.setEncoding("utf8");res.on("data",s=>raw+=s);
      res.on("end",()=>{try{assert.equal(JSON.parse(raw).rows[0][1],"Карточка 1");resolve()}catch(e){reject(e)}});
    });
    req.on("error",reject);req.write(body.slice(0,5));setTimeout(()=>req.end(body.slice(5)),20);
  });
  // Compare the materialized index with a clean sort on both sides of
  // the first-page boundary, including an entry that moves across it.
  const sortedCheck=`
    with sorted as (
      select id::text||name card,row_number() over(order by name collate "ru-x-icu",id) n
      from glow.clients where cabinet_id='${b.id}'
    )
    select (g.entries=string_agg(card,chr(31) order by n)
      and g.first_page=string_agg(card,chr(31) order by n) filter(where n<=50)
      and g.total=count(*))::int from sorted cross join gd_cache.name_order g
      where g.cabinet_id='${b.id}' group by g.entries,g.first_page,g.total`;
  const verifyNames=()=>assert.equal(fixture(sortedCheck),"1");
  fixture(`insert into glow.clients(cabinet_id,name)
    select '${b.id}','Тест '||lpad(n::text,3,'0') from generate_series(1,511) n`);
  verifyNames();
  assert.match((await read(b)).revision,/^idx-/);
  // One psql call so the client event loop isn't blocked by a series
  // of Docker launches longer than a keep-alive socket's lifetime.
  const changes=[1,49,50,511].map(n=>`update glow.clients set name=name||' плюс'
    where cabinet_id='${b.id}' and name='Тест ${String(n).padStart(3,"0")}'`);
  changes.push(`update glow.clients set name='Аарон' where cabinet_id='${b.id}' and name='Тест 511 плюс'`);
  assert.equal(fixture(changes.map(q=>q+";"+sortedCheck+";").join("\n")),"1\n1\n1\n1\n1");
  fixture(`insert into glow.clients(cabinet_id,name) values('${b.id}','Ещё одна')`);
  const full=await read(b);
  assert.equal(full.total,513);
  assert.doesNotMatch(full.revision,/^idx-/);
  fixture(`delete from glow.clients where cabinet_id='${b.id}' and name='Ещё одна'`);
  verifyNames();
  assert.match((await read(b)).revision,/^idx-/);
  fixture(`delete from glow.sessions where digest='${b.digest}'`);
  await read(b,"",404);
  console.log("PASS session isolation, data, rollback, flags, block, expiry, fragmented POST, logout");
});
