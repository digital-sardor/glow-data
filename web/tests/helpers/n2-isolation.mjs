import assert from "node:assert/strict";
import { withTestCabinet } from "./n2-cabinet.mjs";

// Политика должна быть ограничена кабинетом и при чтении, и при записи.
// Проверка условия нужна и на пустых таблицах: в них чтение само по себе ничего не доказывает.
function cabinetPredicate(expression) {
  // PostgreSQL prints the one-time scalar subquery with an explicit alias.
  // Match only these complete predicates. Extra clauses must still fail.
  return expression === "(cabinet_id = glow.current_cabinet())" ||
    expression === "(cabinet_id = current_cabinet())" ||
    expression === "(cabinet_id = ( SELECT glow.current_cabinet() AS current_cabinet))";
}

export async function checkTenantTables(first, second) {
  for (const [cabinet, value] of [[first, "basic"], [second, "pro"]]) {
    await cabinet.inCabinet(sql => sql`insert into glow.cabinet_prefs (key, value) values ('cabinet-tier', ${value})`);
  }
  // The same prepared statement must see the current transaction setting,
  // including a missing scope. The subquery must never be cached per connection.
  await first.inCabinet(async sql => {
    await sql`insert into glow.clients(name) values ('Проверка области')`;
    await sql`prepare scope_probe as select count(*)::int n from glow.clients`;
    try {
      for (const [id,expected] of [[first.id,1],[second.id,0],["",0],[first.id,1]]) {
        await sql`select set_config('glow.cabinet_id',${id},true)`;
        assert.equal((await sql`execute scope_probe`)[0].n,expected);
      }
    } finally {
      await sql`deallocate scope_probe`;
    }
  });
  for (const [self, other] of [[first, second], [second, first]]) {
    await self.inCabinet(async sql => {
      const [{ role }] = await sql`select current_user as role`;
      assert.equal(role, "glow_app");
      const tables = await sql`select t.relname as name, row_security_active(t.oid) as secured,
        has_table_privilege(t.oid, 'SELECT') as readable
        from pg_class t join pg_namespace n on n.oid = t.relnamespace
        join pg_attribute a on a.attrelid = t.oid and a.attname = 'cabinet_id' and not a.attisdropped
        where n.nspname = 'glow' and t.relkind in ('r','p') order by t.relname`;
      const rules = await sql`select tablename, cmd, qual, with_check, permissive from pg_policies
        where schemaname = 'glow' and ('public' = any(roles) or exists (
          select from unnest(roles) r where r <> 'public' and pg_has_role(current_user, r, 'member')))`;
      for (const table of tables) {
        if (table.name === "accounts") {
          assert.equal(table.readable,false,"Роль кабинета не получает таблицу авторизации");
          continue;
        }
        assert.ok(table.secured, `glow.${table.name}: ограничения строк должны действовать для роли приложения`);
        const policies = rules.filter(p => p.tablename === table.name && p.permissive === "PERMISSIVE");
        assert.ok(policies.length, `glow.${table.name}: нужна политика кабинета`);
        for (const p of policies) {
          if (p.cmd !== "INSERT") assert.ok(cabinetPredicate(p.qual), `${table.name}: чтение по кабинету`);
          if (["ALL","INSERT","UPDATE"].includes(p.cmd)) {
            assert.ok(cabinetPredicate(p.with_check ?? p.qual), `${table.name}: запись по кабинету`);
          }
        }
        if (table.readable) {
          const [row] = await sql`select count(*)::int as n from glow.${sql(table.name)} where cabinet_id = ${other.id}`;
          assert.equal(row.n, 0, `glow.${table.name}: видны только свои строки`);
        }
      }
      const settings = await sql`select value from glow.cabinet_prefs where key = 'cabinet-tier'`;
      assert.deepEqual(settings.map(row => row.value), [self === first ? "basic" : "pro"]);
      const mine = await sql`select cabinet_id from glow.profiles`;
      assert.deepEqual(mine.map(x => x.cabinet_id), [self.id]);
      console.log(`Изоляция: проверено таблиц с cabinet_id — ${tables.length}, включая реестр входа.`);
    });
  }
}

export const checkIsolation = () => withTestCabinet("isolation-a", a =>
  withTestCabinet("isolation-b", b => checkTenantTables(a, b)));
