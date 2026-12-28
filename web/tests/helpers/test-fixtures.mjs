// Local generated fixtures. Disk markers let the next run collect a fixture left by a killed process.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { query } from "../../scripts/local-db.mjs";
import { localStorage } from "../../scripts/local-s3.mjs";

const markers = fileURLToPath(new URL("../../tmp/test-cabinets/", import.meta.url));
const owned = new Set();
const generated = /^test-[a-z0-9-]+-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}@example\.test$/;
let recovery;

export function hasTestCabinetMarker(email) {
  return typeof email === "string" && generated.test(email) && existsSync(join(markers, email));
}

export function credentials(label = "cabinet") {
  assert.match(label, /^[a-z0-9-]+$/);
  const email = `test-${label}-${randomUUID()}@example.test`;
  mkdirSync(markers, { recursive: true });
  writeFileSync(join(markers,email), String(process.pid), { flag: "wx", mode: 0o600 });
  owned.add(email);
  if (!recovery) {
    recovery = recoverAbandoned().catch(() => {
      process.exitCode = 1;
      console.error("Не удалось убрать оставшийся тестовый кабинет.");
    });
    process.once("beforeExit", cleanupOwned);
    for (const [signal, code] of [["SIGINT",130],["SIGTERM",143]]) {
      process.once(signal, () => { cleanupOwned().finally(() => process.exit(code)); });
    }
  }
  return { email, password: randomBytes(24).toString("hex") };
}

async function cleanupOwned() {
  await recovery;
  for (const email of owned) await cleanCabinet(email);
}

async function recoverAbandoned() {
  for (const email of readdirSync(markers).filter(name => generated.test(name))) {
    let pid;
    try { pid = Number(readFileSync(join(markers,email),"utf8")); }
    catch (error) { if (error.code === "ENOENT") continue; throw error; }
    if (!Number.isSafeInteger(pid) || pid <= 0) continue;
    try { process.kill(pid,0); } catch (error) {
      if (error.code === "ESRCH") await cleanCabinet(email);
    }
  }
}

export async function removeLocalFixture(email) {
  assert.match(email, /^(?:test-[a-z0-9-]+|[dg]-empty-\d+-\d+(?:light|dark)|t2-[a-z0-9-]+|t3-sveta-\d+|day-u-[a-f0-9]{8})@example\.test$/);
  assert.ok(![process.env.DEMO_CABINET_EMAIL, process.env.CONTROL_CABINET_EMAIL].includes(email),
    "Демо и контрольный кабинет защищены от уборки.");
  const keys = query(`select files.key from glow.photos p join glow.accounts a on a.cabinet_id=p.cabinet_id
    cross join lateral (values (p.object_key::text),('incoming/'||p.object_key::text)) files(key)
    where a.email='${email}' and not exists(select from glow.photos other
      where other.object_key=p.object_key and other.cabinet_id<>p.cabinet_id)
    union all select p.thumbnail_key::text from glow.photos p join glow.accounts a on a.cabinet_id=p.cabinet_id
    where a.email='${email}' and p.thumbnail_prepared_at is not null`).split("\n").filter(Boolean);
  if (keys.length) {
    const {storage,bucket} = localStorage();
    try {
      for (let i=0; i<keys.length; i+=16) {
        await Promise.all(keys.slice(i,i+16).map(Key => storage.send(new DeleteObjectCommand({Bucket:bucket,Key}))));
      }
    } finally { storage.destroy(); }
  }
  query(`begin;
    set local session_replication_role = replica;
    create temp table remove_cabinet on commit drop as select id, cabinet_id from glow.accounts where email='${email}';
    delete from glow.sessions where account_id in (select id from remove_cabinet);
    delete from glow.auth_attempts where email='${email}';
    -- Registration creates a trial and replication mode suppresses its cascade.
    delete from admin.subscriptions where cabinet_id in (select cabinet_id from remove_cabinet);
    select format('delete from %I.%I where cabinet_id in (select cabinet_id from pg_temp.remove_cabinet)', n.nspname, t.relname)
      from pg_class t join pg_namespace n on n.oid = t.relnamespace
      join pg_attribute a on a.attrelid = t.oid and a.attname = 'cabinet_id' and not a.attisdropped
      where n.nspname = 'glow' and t.relkind in ('r','p') and not t.relispartition
    \\gexec
    -- The parent must be deleted with FK triggers enabled (admin.flags, notes, blocks).
    set local session_replication_role = origin;
    delete from glow.cabinets where id in (select cabinet_id from remove_cabinet);
    commit;`);
}

export async function cleanCabinet(email) {
  assert.match(email, generated);
  await removeLocalFixture(email);
  owned.delete(email);
  try { unlinkSync(join(markers,email)); }
  catch (error) { if (error.code !== "ENOENT") throw error; }
}
