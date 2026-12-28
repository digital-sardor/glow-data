import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import postgres from "postgres";
import { credentials, cleanCabinet } from "./local.mjs";

const { email } = credentials("auth-limit");
assert.equal(new URL(process.env.AUTH_DATABASE_URL).hostname, "127.0.0.1");
const db = postgres(process.env.AUTH_DATABASE_URL, { max: 1, prepare: false });
const first = Math.floor(Math.random() * 0x10000).toString(16);
const sources = Array.from({ length: 50 }, (_, i) => `2001:db8:${first}:${i.toString(16)}::/64`);
const invite = randomUUID().replaceAll("-", "") + "dead";
try {
  const { clientNetwork } = await import("../lib/client-network.ts");
  const { reserveAuthAttempt, recordLoginSuccess } = await import("../lib/auth-attempts.ts");
  assert.equal(clientNetwork("2001:0db8:a:b::1"), clientNetwork("2001:db8:a:b:34::2"));
  assert.notEqual(clientNetwork("2001:db8:a:b::1"), clientNetwork("2001:db8:a:c::1"));
  assert.equal(clientNetwork("::ffff:192.0.2.12"), "192.0.2.12");
  assert.equal(clientNetwork("192.0.2.12"), "192.0.2.12");

  // The database limit uses a shared account bucket across independent network fixtures.
  const decisions = [];
  for (const source of sources) decisions.push(await reserveAuthAttempt(db, email, source, "login"));
  assert.equal(decisions.filter(entry => entry.allowed).length, 30);
  assert.ok(decisions.slice(30).every(entry => entry.reason === "account"));

  await db`delete from glow.auth_attempts where email=${email}`;
  for (let i = 0; i < 3; i++) assert.ok((await reserveAuthAttempt(db, email, sources[0], "login")).allowed);
  const accepted = await reserveAuthAttempt(db, email, sources[0], "login");
  assert.ok(accepted.allowed);
  await db.begin(async sql => {
    await recordLoginSuccess(sql, email, sources[0], accepted);
  });
  const counters = await db`select attempts from glow.auth_attempts where email=${email} order by purpose`;
  assert.deepEqual(counters.map(row => row.attempts), [3, 3]);

  const inviteDigest = createHash("sha256").update(invite).digest("hex");
  await db`insert into glow.auth_attempts(email,source,purpose,started_at,attempts)
    values(${inviteDigest},'','invite-code',now(),10)`;
  const denied = await reserveAuthAttempt(db, email, sources[1], "register", invite);
  assert.equal(denied.reason, "invite");
  await db`delete from glow.auth_attempts where email=${inviteDigest} and purpose='invite-code'`;
} finally {
  await db`delete from glow.auth_attempts where source in ${db(sources)}`;
  await db.end();
  await cleanCabinet(email);
}
console.log("Лимит почты объединяет 50 сетей, IPv6 группируется по /64, удачный вход не учитывается как ошибка, приглашение имеет свой лимит.");
