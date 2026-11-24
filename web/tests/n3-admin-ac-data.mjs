import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { rollbackFixture } from "./n3-admin-operations.mjs";

await rollbackFixture(async ({ sql, change, cab }) => {
  await sql`reset role`;
  const [internal] = await sql`insert into glow.cabinets default values returning id`;
  await sql`insert into glow.accounts(cabinet_id,email,password_hash)
    values(${internal.id},${"test-ac-" + randomUUID() + "@example.test"},'disabled')`;
  await sql`set local role glow_admin`;
  const report = async (section, id = null) => (await sql`select admin.report(${section},${id}) result`)[0].result;
  assert.equal(await report("cabinet", internal.id), null);
  assert.ok(!(await report("cabinets")).some(row => row.cabinet_id === internal.id));
  await change("settings", { show_internal: true });
  assert.equal((await report("cabinet", internal.id)).panel_kind, "internal");
  await change("settings", { show_internal: false });
  const payment = { id: randomUUID(), cabinet_id: cab, amount_sum: 90000, method: "cash", tier: "pro", paid_until: "2035-01-01" };
  await assert.rejects(sql.savepoint(() => change("payment_renew", { ...payment, tier: "unknown" })));
  assert.equal((await report("cabinet", cab)).payments.length, 0);
  await change("payment_renew", payment);
  await change("payment_renew", payment);
  await change("subscription", { cabinet_id: cab, tier: "basic", status: "active", paid_until: payment.paid_until });
  const row = await report("cabinet", cab);
  assert.equal(row.paid_until, payment.paid_until);
  assert.equal(row.payments.length, 1);
  const entry = (await report("journal", cab)).find(row => row.action === "subscriptions.update");
  assert.equal(entry.actor, "Сардор");
  assert.equal(entry.details.before.tier, "pro");
  assert.equal(entry.details.after.tier, "basic");
});
console.log("Служебные кабинеты, повтор и откат продления, имя владельца и история изменений проверены.");
