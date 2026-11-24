import assert from "node:assert/strict";
import { createHash,randomBytes,randomUUID } from "node:crypto";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";

await isolatedPanel(async({owner,app,fixture})=>{
  const digest=v=>createHash("sha256").update(v).digest("hex");
  const secret=()=>randomBytes(32).toString("hex");
  const invite=secret(),pw=secret(),keys=[secret(),secret()];
  fixture("select admin.issue_setup('owner@example.test','"+digest(invite)+"')");
  const attempts=await Promise.all(keys.map(key=>owner`select admin.setup(${digest(invite)},${digest(pw)},${digest(key)}) ok`));
  assert.equal(attempts.filter(([r])=>r.ok).length,1);
  const session=digest(keys[attempts.findIndex(([r])=>r.ok)]);
  const change=(op,data)=>owner.begin(async sql=>{
    await sql`select set_config('admin.session_digest',${session},true)`;
    return sql`select admin.change(${op},${sql.json(data)})`;
  });
  const [account]=await app`select glow.panel_register('cabinet@example.test','disabled','') id`;
  const [{cabinet_id}]=await app`select cabinet_id from glow.accounts where id=${account.id}`;
  const payment={id:randomUUID(),cabinet_id,amount_sum:40000,method:"cash"};
  await Promise.all([change("payment",payment),change("payment",payment)]);
  const reversed=await Promise.allSettled([1,2].map(()=>change("reverse_payment",{id:randomUUID(),reversal_of:payment.id})));
  assert.equal(reversed.filter(x=>x.status==="fulfilled").length,1);
  assert.equal(reversed.find(x=>x.status==="rejected").reason.code,"23505");
  assert.equal(fixture("select count(*)||'/'||sum(amount_sum) from admin.payments"),"2/0");
  assert.equal(fixture("select count(*) from admin.journal where action='payments.insert'"),"2");
  console.log("Параллельные запросы: одна установка пароля, одна оплата, одно исправление, две записи в журнале.");
});
