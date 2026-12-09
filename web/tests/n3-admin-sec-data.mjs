import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";

await isolatedPanel(async ({ owner, app, fixture }) => {
  const ownerEmail = "owner-sec@example.test";
  const digest = randomBytes(32).toString("hex");
  fixture(`
    with account as (insert into admin.owners(email) values ('${ownerEmail}') returning id)
    insert into admin.sessions(digest,owner_id,expires_at) select '${digest}',id,now()+interval '1 hour' from account;
  `);
  const authorized = work => owner.begin(async sql => {
    await sql`select set_config('admin.session_digest',${digest},true)`;
    return work(sql);
  });
  const change = (operation, values) =>
    authorized(sql => sql`select admin.change(${operation},${sql.json(values)})`);
  const report = (section, id = null) => authorized(async sql =>
    (await sql`select admin.report(${section},${id}) as data`)[0].data);

  const [acl] = await owner`
    select has_schema_privilege('glow','USAGE') as clinical_schema,
      (select count(*)::int from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname in ('glow','admin') and c.relkind in ('r','p','v','m')
        and (has_any_column_privilege(c.oid,'SELECT,INSERT,UPDATE,REFERENCES')
          or has_table_privilege(c.oid,'DELETE,TRUNCATE,TRIGGER'))) as direct_relations,
      (select count(*)::int from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='admin' and has_function_privilege(p.oid,'EXECUTE')) as owner_api
  `;
  assert.deepEqual(acl, { clinical_schema: false, direct_relations: 0, owner_api:12 });
  const [appAcl] = await app`select has_schema_privilege('admin','USAGE') allowed`;
  assert.equal(appAcl.allowed, false);

  const cabinet = randomUUID();
  const internal = randomUUID();
  const client = randomUUID();
  const visit = randomUUID();
  const clientName = "Учебная клиентка SEC 49137";
  const phone = "+998990004913";
  const objectKey = randomUUID();
  const note = "Учебная заметка SEC 82371";
  const health = "Учебная анкета SEC 12784";
  const amount = 5312981;
  fixture(`
    insert into glow.cabinets(id,registered_at) values ('${cabinet}',now()-interval '10 days'),('${internal}',now());
    insert into glow.accounts(cabinet_id,email,password_hash) values
      ('${cabinet}','studio-sec@example.test','disabled'),('${internal}','test-sec-hidden@example.test','disabled');
    insert into glow.clients(id,cabinet_id,name,phone) values ('${client}','${cabinet}','${clientName}','${phone}');
    insert into glow.visits(id,cabinet_id,client_id,visited_on) values ('${visit}','${cabinet}','${client}',glow.business_date());
    insert into glow.photos(cabinet_id,client_id,object_key,uploaded_at) values ('${cabinet}','${client}','${objectKey}',now());
    insert into glow.payments(cabinet_id,client_id,amount_sum) values ('${cabinet}','${client}',${amount});
    insert into glow.client_notes(cabinet_id,client_id,body) values ('${cabinet}','${client}','${note}');
    insert into glow.medical_health(cabinet_id,client_id,allergies) values ('${cabinet}','${client}','${health}');
  `);
  const sections = ["overview", "cabinets", "cabinet", "sales", "lead", "payments", "messages", "product", "system", "journal", "security", "filters"];
  for (const section of sections) {
    await assert.rejects(owner`select admin.report(${section})`, { code: "42501" });
    const output = JSON.stringify(await report(section, section === "cabinet" ? cabinet : null));
    for (const marker of [client, visit, clientName, phone, objectKey, note, health, String(amount)])
      assert.ok(!output.includes(marker), section);
  }
  for (const id of [client, visit, internal, randomUUID()]) {
    assert.equal(await report("cabinet", id), null);
    assert.equal(await report("lead", id), null);
  }
  const summary = await report("cabinet", cabinet);
  assert.deepEqual({ clients: summary.clients, visits: summary.visits, photos: summary.photos }, { clients: 1, visits: 1, photos: 1 });

  const businessDate = fixture("select glow.business_date()-1");
  const payment = { id: randomUUID(), cabinet_id: cabinet, amount_sum: "190000", method: "transfer", paid_on: businessDate };
  await assert.rejects(owner`select admin.change('payment',${owner.json(payment)})`, { code: "42501" });
  for (const cabinetId of [internal, client, randomUUID()]) {
    for (const operation of ["payment", "payment_renew"])
      await assert.rejects(change(operation, { ...payment, cabinet_id: cabinetId }), { message: "Кабинет недоступен" });
  }
  for (const value of ["0", "-190000", "1000000001", "9007199254740992"])
    await assert.rejects(change("payment", { ...payment, amount_sum: value }), { message: "Недопустимая сумма оплаты" });
  await assert.rejects(change("payment", { ...payment, paid_on: fixture("select glow.business_date()-20") }),
    { message: "Дата оплаты раньше регистрации кабинета" });
  await assert.rejects(change("payment", { ...payment, paid_on: fixture("select glow.business_date()+1") }),
    { message: "Дата оплаты в будущем" });
  await assert.rejects(change("payment", { ...payment, paid_on: "-infinity" }),
    { message: "Недопустимая дата оплаты" });

  await Promise.all([change("payment", payment), change("payment", payment)]);
  const other = randomUUID();
  fixture(`
    insert into glow.cabinets(id,registered_at) values ('${other}',now()-interval '10 days');
    insert into glow.accounts(cabinet_id,email,password_hash) values ('${other}','second-sec@example.test','disabled');
  `);
  await assert.rejects(change("payment", { ...payment, cabinet_id: other }), { message: "Номер платежа уже использован" });
  await assert.rejects(change("payment_renew", { ...payment, tier: "pro", paid_until: fixture("select glow.business_date()+30") }),
    { message: "Номер платежа уже использован" });
  const journal = await report("journal");
  const logged = journal.filter(row => row.action === "payments.insert");
  assert.equal(logged.length, 1);
  assert.equal(fixture(`select actor from admin.journal where action='payments.insert' and target='${payment.id}'`), ownerEmail);
  assert.equal(logged[0].target, payment.id);
  assert.equal(logged[0].cabinet_id, cabinet);
  assert.equal(logged[0].details.after.amount_sum, Number(payment.amount_sum));
  assert.deepEqual((await report("payments")).payments.map(row => row.id), [payment.id]);
  const boundaryId = randomUUID();
  await change("payment", { ...payment, id: boundaryId, amount_sum: "1000000000" });
  await change("reverse_payment", { id: randomUUID(), reversal_of: boundaryId });
  assert.equal((await report("payments")).payments.reduce((sum, row) => sum + row.amount_sum, 0), 190000);

  await change("settings", { self_tier: false });
  await change("subscription", { cabinet_id: cabinet, tier: "basic", status: "trial", trial_until: fixture("select glow.business_date()+10") });
  await app.begin(async sql => {
    await sql`select set_config('glow.cabinet_id',${cabinet},true)`;
    assert.equal((await sql`select glow.panel_self_tier('pro') as changed`)[0].changed, false);
    assert.equal((await sql`select glow.panel_policy()->>'tier' as tier`)[0].tier, "basic");
  });

  const secret = createHash("sha256").update(randomUUID()).digest("hex");
  fixture(`update admin.owners set otp_secret=decode(repeat('01',20),'hex'),
    password_hash=admin_crypto.crypt('${secret}',admin_crypto.gen_salt('bf',4)) where email='${ownerEmail}'`);
  fixture(`insert into admin.login_attempts(source,address,started_at,attempts) values
    (':email-password','${ownerEmail}',now(),30),(':email-otp','${ownerEmail}',now(),5)`);
  const fromAnotherNetwork = code => owner`select admin.sign_in(${ownerEmail},${secret},
    ${randomBytes(32).toString("hex")},${code},'192.0.2.24') as status`;
  assert.equal((await fromAnotherNetwork(null))[0].status, "limited_account");
  fixture(`delete from admin.login_attempts where source=':email-password' and address='${ownerEmail}'`);
  assert.equal((await fromAnotherNetwork(null))[0].status, "limited_otp");
  fixture(`delete from admin.login_attempts where source=':email-otp' and address='${ownerEmail}'`);
  for (let attempt = 0; attempt < 5; attempt++) {
    const nextSession = randomBytes(32).toString("hex");
    const [row] = await owner`select admin.sign_in(${ownerEmail},${secret},${nextSession},'invalid') as status`;
    assert.equal(row.status, "otp_invalid");
  }
  const [limit] = await owner`select admin.sign_in(${ownerEmail},${secret},${randomBytes(32).toString("hex")},'') as status`;
  assert.equal(limit.status, "limited");
});
console.log("Права роли, сводные отчёты, проверка сумм и дат, повтор оплаты, журнал, связь с кабинетом и лимит второго шага прошли.");
