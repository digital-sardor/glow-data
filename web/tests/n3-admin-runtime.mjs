import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";

await isolatedPanel(async fixture=>{
  const cab=randomUUID();
  fixture.fixture(`insert into glow.cabinets(id) values ('${cab}');
    insert into admin.runtime_counts values (glow.business_date()-31,'more',50,100),
      (glow.business_date()-7,'list',500,100),(glow.business_date()-6,'filter',50,2);`);
  await fixture.app.begin(async sql=>{
    await sql`select set_config('glow.cabinet_id',${cab},true)`;
    const events=[...Array(18).fill({op:"search",ms:100}),{op:"search",ms:550},{op:"search",ms:1050}];
    await sql`select glow.record_runtime(${sql.json(events)})`;
    await sql`select glow.record_runtime(${sql.json([{op:"search",ms:-1},{op:"offline",ms:0}])})`;
    await assert.rejects(sql.savepoint(tx=>tx`select * from admin.runtime_counts`),{code:"42501"});
  });
  await withAdminBrowser(async({report})=>{
    const {runtime}=await report("system");
    const row=runtime.find(r=>r.operation==="search");
    assert.deepEqual(row,{operation:"search",median:100,p95:550,failed:1,hits:21,slow:2});
    assert.equal(runtime.length,3);
    assert.equal(runtime.find(r=>r.operation==="offline").p95,null);
    assert.equal(runtime.find(r=>r.operation==="filter").hits,2);
    assert.equal(fixture.fixture("select count(*) from admin.runtime_counts where day<glow.business_date()-29"),"0");
    console.log("PASS: weighted median, p95, 7-day window, retention and role isolation");
  },{...fixture,base:new URL(process.env.ADMIN_TEST_BASE ?? "http://127.0.0.1:3000")});
});
