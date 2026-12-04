import assert from "node:assert/strict";
import { maintenance } from "../scripts/admin-local.mjs";
import { seedAdminDemo } from "../scripts/admin-demo.mjs";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";

await isolatedPanel(async ({ database }) => {

const sql=maintenance(database);
try {
  const protectedEmails=[process.env.DEMO_CABINET_EMAIL,process.env.CONTROL_CABINET_EMAIL].filter(Boolean);
  const protectedState=()=>sql`select a.cabinet_id,
    (select count(*) from glow.clients where cabinet_id=a.cabinet_id) clients,
    (select count(*) from glow.visits where cabinet_id=a.cabinet_id) visits,
    (select count(*) from admin.subscriptions where cabinet_id=a.cabinet_id) subscriptions
    from glow.accounts a where email=any(${protectedEmails}) order by 1`;
  const [fixture] = await sql`insert into glow.cabinets default values returning id`;
  const protectedEmail = protectedEmails[0] ?? "protected@example.test";
  if (!protectedEmails.length) protectedEmails.push(protectedEmail);
  await sql`insert into glow.accounts(cabinet_id,email,password_hash)
    values(${fixture.id},${protectedEmail},'fixture')`;
  const before=await protectedState();
  assert.equal(before.length, 1);
  await seedAdminDemo(database);
  assert.equal(await seedAdminDemo(database),0);
  assert.deepEqual(await protectedState(),before);
  const [r]=await sql`select count(*)::int cabinets, count(distinct tier)::int tiers, count(distinct status)::int statuses,
    count(*) filter(where health='silent' or health='at_risk')::int quiet,
    max(registered_at)::date-min(registered_at)::date span from admin.directory where email like '%@aa-demo.example.test'`;
  assert.equal(r.cabinets,40); assert.equal(r.tiers,2); assert.equal(r.statuses,4);
  assert.ok(r.quiet>0 && r.span>=175);
  assert.equal((await sql`select count(distinct stage)::int n from admin.leads where contact like '%@aa-demo.example.test'`)[0].n,5);
  console.log("40 учебных кабинетов, полгода, 4 статуса подписки, 5 стадий продаж. Повтор запуска без дублей.");
} finally {await sql.end();}
});
