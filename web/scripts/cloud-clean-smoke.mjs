// Maintenance only. The panel and the cabinet never call this script.
import { pathToFileURL } from "node:url";
import { query } from "./local-db.mjs";

export function cleanSmokeCabinets(runQuery = query) {
  return runQuery(`
    create temporary table smoke_cleanup (matched integer not null, removed integer not null);
    do $cleanup$
    declare
      candidate record;
      relation record;
      occupied boolean;
      matched integer := 0;
      removed integer := 0;
    begin
      for candidate in
        select a.id as account_id, a.cabinet_id, a.email, c.registered_at
        from glow.accounts a join glow.cabinets c on c.id = a.cabinet_id
        where a.email ~ '^smoke-[a-z0-9][a-z0-9._+-]*@example[.]test$'
        order by c.id
        for update of c, a
      loop
        matched := matched + 1;
        -- Invitations reference a cabinet as used_by rather than cabinet_id.
        if exists (select from admin.invitations where used_by = candidate.cabinet_id) then
          continue;
        end if;
        -- A trial created in the same transaction as registration is technical data.
        perform 1 from admin.subscriptions where cabinet_id = candidate.cabinet_id for update;
        if exists (select from admin.subscriptions where cabinet_id = candidate.cabinet_id and
          (status <> 'trial' or tier <> 'pro' or paid_until is not null or agreed_price_sum is not null
           or billing_months is not null or updated_at is distinct from candidate.registered_at)) then
          continue;
        end if;

        -- Keep the registration audit entry. Any later action makes the cabinet ineligible.
        if exists (select from admin.journal where cabinet_id = candidate.cabinet_id
          and (action <> 'subscriptions.insert' or details->>'status' is distinct from 'trial')) then
          continue;
        end if;
        occupied := false;
        -- Inspect all tables with cabinet data, including newer modules. Any row protects the cabinet.
        for relation in
          select table_schema, table_name
          from information_schema.columns
          join information_schema.tables using (table_catalog, table_schema, table_name)
          where table_schema in ('glow', 'admin') and table_type = 'BASE TABLE' and column_name = 'cabinet_id'
            and (table_schema, table_name) not in (('glow', 'accounts'), ('admin', 'subscriptions'), ('admin', 'journal'))
        loop
          execute format('select exists (select from %I.%I where cabinet_id = $1)',
            relation.table_schema, relation.table_name) into occupied using candidate.cabinet_id;
          exit when occupied;
        end loop;
        if occupied then continue; end if;

        delete from glow.auth_attempts where email = candidate.email;
        -- The foreign keys remove sessions and the untouched trial with their parent records.
        delete from glow.accounts where id = candidate.account_id;
        delete from glow.cabinets where id = candidate.cabinet_id;
        removed := removed + 1;
      end loop;
      insert into pg_temp.smoke_cleanup values (matched, removed);
    end;
    $cleanup$;
    select matched, removed from pg_temp.smoke_cleanup;
  `);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!["local", "cloud"].includes(process.env.DEMO_TARGET)) {
    console.error("Укажите DEMO_TARGET=local или DEMO_TARGET=cloud.");
    process.exitCode = 1;
  } else {
    const counts = cleanSmokeCabinets().match(/^(\d+)\|(\d+)$/);
    if (!counts) throw new Error("База не вернула итоги уборки.");
    const matched = Number(counts[1]), removed = Number(counts[2]);
    console.log(`Найдено: ${matched}. Удалено пустых: ${removed}. Оставлено с данными: ${matched - removed}.`);
  }
}
