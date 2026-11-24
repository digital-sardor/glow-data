import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { maintenance } from "../scripts/admin-local.mjs";

export async function rollbackFixture(work) {
  const db=maintenance();
  const rollback=new Error("fixture rollback");
  try {
    await assert.rejects(db.begin(async sql=>{
      const email=randomUUID()+"@example.test", digest=randomBytes(32).toString("hex");
      const [owner]=await sql`insert into admin.owners(email) values(${email}) returning id`;
      await sql`insert into admin.sessions values(${digest},${owner.id},now()+interval '1 hour')`;
      const [cab]=await sql`insert into glow.cabinets default values returning id`;
      await sql`insert into glow.accounts(cabinet_id,email,password_hash) values(${cab.id},${email},'disabled')`;
      await sql`set local role glow_admin`;
      await sql`select set_config('admin.session_digest',${digest},true)`;
      const change=(op,p)=>sql`select admin.change(${op},${sql.json(p)})`;
      await work({sql,change,cab:cab.id,email,digest});
      throw rollback;
    }),err=>err===rollback);
  } finally {await db.end();}
}

async function operations() {
  await rollbackFixture(async({sql,change,cab,email})=>{
    const id=randomUUID(), lead=randomUUID(), news=randomUUID(), filter=randomUUID();
    await change("lead",{id:lead,name:"Учебный лид",contact:"@training",stage:"new"});
    await change("invitation",{id:randomUUID(),tier:"pro",lead_id:lead,trial_days:7,valid_until:"2030-01-01"});
    await change("subscription",{cabinet_id:cab,tier:"pro",status:"active",paid_until:"2030-01-01"});
    const pay={id,cabinet_id:cab,amount_sum:150000,method:"click"};
    await change("payment",pay);
    await change("payment",pay);
    await assert.rejects(sql.savepoint(()=>change("payment",{...pay,amount_sum:4})),{code:"P0001"});
    await change("reverse_payment",{id:randomUUID(),reversal_of:id});
    await change("block",{cabinet_id:cab,blocked:true});
    await change("cabinet_note",{cabinet_id:cab,source:"Учебный показ",note:"Написать"});
    await change("news",{id:news,title:"Обновление",body:"Текст новости",published:false});
    await change("news",{id:news,title:"Обновление",body:"Текст новости",published:true});
    await change("flag",{cabinet_id:cab,feature:"services",enabled:false});
    await change("settings",{announcement:"Учебное объявление"});
    await change("tariff",{tier:"pro",price_sum:180000,period_months:1,trial_days:14});
    await change("filter",{id:filter,name:"Без оплаты",filters:{status:"overdue"}});
    await change("remove_filter",{id:filter});
    await assert.rejects(sql.savepoint(tx=>tx`update admin.payments set amount_sum=1`),{code:"42501"});
    await assert.rejects(sql.savepoint(tx=>tx`delete from admin.journal`),{code:"42501"});
    await sql`reset role`;
    for(const stmt of ["update admin.payments set amount_sum=1 where false","delete from admin.payments where false",
                       "delete from admin.journal where false"])
      await assert.rejects(sql.savepoint(tx=>tx.unsafe(stmt)),{code:"55000"});
    const [sum]=await sql`select sum(amount_sum)::int total,count(*)::int n from admin.payments where cabinet_id=${cab}`;
    assert.deepEqual(sum,{total:0,n:2});
    const rows=await sql`select action from admin.journal where actor=${email} order by id`;
    assert.deepEqual(rows.map(r=>r.action),["leads.insert","invitations.insert","subscriptions.insert","payments.insert",
      "payments.insert","blocks.insert","cabinet_notes.insert","news.insert","news.update","flags.insert","settings.update",
      "tariffs.update","saved_filters.insert","saved_filters.delete"]);
  });
  console.log("Операции владельца, повтор оплаты, обратная запись и неизменяемый журнал проверены.");
}
if (import.meta.main) await operations();
