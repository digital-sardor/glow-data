import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rollbackFixture } from "./n3-admin-operations.mjs";

await rollbackFixture(async({sql,cab,change})=>{
  await sql`reset role`;
  const sentinel="Private-"+randomUUID();
  await sql`update glow.cabinets set registered_at=now()-interval '20 days' where id=${cab}`;
  await sql`insert into glow.clients(cabinet_id,name,phone,notes,created_on)
    select ${cab},${sentinel},${sentinel},${sentinel},glow.business_date()-17 from generate_series(1,2000)`;
  await sql`insert into glow.visits(cabinet_id,client_id,visited_on,notes)
    select c.cabinet_id,c.id,glow.business_date()-i,${sentinel} from glow.clients c cross join generate_series(0,11)i
    where c.cabinet_id=${cab}`;
  await sql`analyze glow.clients`;
  await sql`analyze glow.visits`;
  if (process.env.ADMIN_EXPLAIN) {
    const [{ "QUERY PLAN": plans }] = await sql`explain (analyze,buffers,format json) select * from admin.directory`;
    const visit = n => {
      if(n["Actual Total Time"]*n["Actual Loops"]>15)
        console.log(n["Node Type"],n["Relation Name"]??"",n["Actual Rows"],n["Actual Loops"],n["Actual Total Time"],n["Rows Removed by Join Filter"]??"");
      (n.Plans??[]).forEach(visit);
    };
    visit(plans[0].Plan);
  }
  const [person]=await sql`select id from glow.clients where cabinet_id=${cab} limit 1`;
  const photo=randomUUID(), clinicalPayment=987654321;
  await sql`insert into glow.medical_health(cabinet_id,client_id,allergies,medications,conditions)
    values(${cab},${person.id},${sentinel},${sentinel},${sentinel})`;
  await sql`insert into glow.client_notes(cabinet_id,client_id,body) values(${cab},${person.id},${sentinel})`;
  await sql`insert into glow.photos(cabinet_id,client_id,object_key,angle,byte_size) values(${cab},${person.id},${photo},${sentinel},9182)`;
  await sql`insert into glow.payments(cabinet_id,client_id,amount_sum,note) values(${cab},${person.id},${clinicalPayment},${sentinel})`;
  const feedback=randomUUID();
  await sql`insert into glow.developer_feedback(cabinet_id,id,body) values(${cab},${feedback},'Сообщение автору сервиса')`;
  await sql`set local role glow_admin`;
  await change("inbox",{id:feedback,cabinet_id:cab,status:"working",note:"Получено"});
  const report=async(section,id=null)=>(await sql`select admin.report(${section},${id}) value`)[0].value;
  const times={};
  for(const name of ["overview","cabinets","cabinet","sales","payments","messages","product","system","security","journal","filters"]) {
    const runs=[];
    for(let i=0;i<4;i++) {
      const start=performance.now();
      const value=await report(name,name==="cabinet"?cab:null);
      runs.push(performance.now()-start);
      const output=JSON.stringify(value);
      for(const confidential of [sentinel,person.id,photo,String(clinicalPayment)]) assert.equal(output.includes(confidential),false,name);
      if(name==="cabinet") {
        assert.equal(value.clients,2000);
        assert.equal(value.photos,1);
        assert.equal(value.storage_bytes,9182);
        assert.equal(value.visits_30d,24000);
        assert.equal(value.messages[0].status,"working");
        assert.ok(value.features.includes("visitNotes"));
        assert.equal(value.weekly.reduce((sum,w)=>sum+w.visits,0),24000);
        assert.ok(value.second_week);
      }
    }
    times[name]=Math.round(runs.slice(1).sort((a,b)=>a-b)[1]);
  }
  assert.equal(await report("cabinet",randomUUID()),null);
  const exposure=await sql`select p.proname name from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='admin' and has_function_privilege(current_user,p.oid,'execute') order by name`;
  assert.deepEqual(exposure.map(p=>p.name),["change","configure_otp","identity","owner_name","record_error","report","setup","setup","sign_in","sign_in","sign_in","sign_out"]);
  assert.equal((await sql`select count(*)::int n from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname in ('glow','admin') and c.relkind in ('r','v','m','p') and has_any_column_privilege(current_user,c.oid,'select')`)[0].n,0);
  await sql`select set_config('admin.session_digest','',true)`;
  await assert.rejects(sql.savepoint(tx=>tx`select admin.report('cabinets')`),{code:"42501"});
  console.log("2 000 клиенток / 24 000 приёмов. Медиана из трёх тёплых запросов, мс:",times);
});
