import assert from "node:assert/strict";
import { probe } from "../scripts/monitor-live.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { base, query } from "./local.mjs";

assert.notEqual(process.env.DEMO_TARGET,"cloud");
const denied=await fetch(new URL("/api/ops/backup",base),{headers:{Authorization:"Bearer invalid"}});
assert.equal(denied.status,401);
assert.deepEqual(await denied.json(),{ok:false});
const now=await fetch(new URL("/api/health",base));
assert.equal(now.status,200);
assert.deepEqual(await now.json(),{ok:true});
assert.equal(now.headers.get("cache-control"),"no-store");
const noop=async()=>{};
const local=url=>fetch(new URL(new URL(url).pathname,base));
const success=await probe(local,noop,true);
assert.ok(success.ok);
let n=0;
const unstable=await probe(url=>++n===1 ? new Response("",{status:503}):local(url),noop);
assert.ok(unstable.ok);
assert.equal(unstable.result[0].checks.length,2);
for (const fail of [()=>new Response("maintenance",{headers:{"content-type":"text/html"}}),
                    ()=>new Response(null,{status:302}),()=>{throw new Error("disconnected")}]) {
  const result=await probe(fail,noop);
  assert.ok(!result.ok && result.result.every(x=>x.checks.length===3));
}
assert.equal((await probe(url=>url.endsWith("/api/health")?Response.json({ok:false}):local(url),noop,true)).ok,false);
for (const [expected,response] of [
  ["cache",()=>Response.json({ok:true})],
  ["dependency",()=>new Response(null,{status:503})],
  ["type",()=>new Response("maintenance")],
  ["contract",()=>Response.json({ok:true,extra:1},{headers:{"Cache-Control":"no-store"}})],
  ["dependency",()=>new Response("{",{headers:{"Content-Type":"application/json","Cache-Control":"no-store"}})],
  ["timeout",()=>{throw new DOMException("timed out","TimeoutError")}],
]) {
  const report=await probe(url=>url.endsWith("/api/health")?response():local(url),noop,true);
  assert.equal(report.ok,false);
  assert.deepEqual(report.result.map(r=>r.checks.length),[1,1,1,3]);
  assert.equal(report.result.at(-1).checks.at(-1).issue,expected);
}
console.log("PASS: live local endpoints, retry, HTTP redirect, content, network and dependency failures");

let owned;
await withTestCabinet("cleanup-drill",async user=>{
  owned=user.id;
  query(`insert into admin.flags(cabinet_id,feature,enabled) values ('${owned}','analytics',true);
    insert into admin.cabinet_notes(cabinet_id,note) values ('${owned}','Учебная заметка');`);
});
for(const table of ["admin.flags","admin.cabinet_notes"]){
  assert.equal(query(`select count(*) from ${table} where cabinet_id='${owned}'`),"0");
}
console.log("PASS: no orphan records after test fixture cleanup");
