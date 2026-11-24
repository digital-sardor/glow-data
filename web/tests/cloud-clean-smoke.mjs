// All deletions happen in a disposable local database with the current schema.
import assert from "node:assert/strict";
import { cleanSmokeCabinets } from "../scripts/cloud-clean-smoke.mjs";
import { isolatedPanel } from "./n3-admin-fresh-install.mjs";

await isolatedPanel(async ({ fixture }) => {
  fixture(`begin;
    with created as (select glow.panel_register('smoke-empty@example.test', 'fixture', null) as id)
      insert into glow.sessions (digest, account_id, expires_at) select 'smoke-fixture', id, now() + interval '1 day' from created;
    insert into glow.auth_attempts values ('smoke-empty@example.test', now(), 1);
    select glow.panel_register('smoke-with-client@example.test', 'fixture', null);
    select glow.panel_register('smoke-with-pref@example.test', 'fixture', null);
    select glow.panel_register('smoke-paid@example.test', 'fixture', null);
    select glow.panel_register('smoke-elsewhere@demo.example.test', 'fixture', null);
    select glow.panel_register('demo@example.test', 'fixture', null);
    insert into glow.clients (cabinet_id, name)
      select cabinet_id, 'Вымышленная клиентка' from glow.accounts where email = 'smoke-with-client@example.test';
    insert into glow.cabinet_prefs (cabinet_id, key, value)
      select cabinet_id, 'period', '12m' from glow.accounts where email = 'smoke-with-pref@example.test';
    update admin.subscriptions set status = 'active', paid_until = current_date + 30
      where cabinet_id = (select cabinet_id from glow.accounts where email = 'smoke-paid@example.test');
    commit;
  `);
  const empty = fixture("select cabinet_id from glow.accounts where email = 'smoke-empty@example.test'");
  assert.match(empty, /^[a-f0-9-]{36}$/);
  assert.equal(cleanSmokeCabinets(fixture), "4|1");
  assert.equal(fixture(`select
    (select count(*) from glow.cabinets where id = '${empty}'),
    (select count(*) from glow.sessions where digest = 'smoke-fixture'),
    (select count(*) from glow.auth_attempts where email = 'smoke-empty@example.test'),
    (select count(*) from admin.subscriptions where cabinet_id = '${empty}');`), "0|0|0|0");
  assert.deepEqual(fixture("select email from glow.accounts order by email").split("\n"), [
    "demo@example.test", "smoke-elsewhere@demo.example.test", "smoke-paid@example.test",
    "smoke-with-client@example.test", "smoke-with-pref@example.test",
  ]);
  assert.equal(cleanSmokeCabinets(fixture), "3|0", "повторный запуск ничего не удаляет");
});
console.log("PASS: очистка удалила пустой smoke-кабинет и сохранила кабинеты с данными и другими адресами.");
