import { createHash } from "node:crypto";
import type { Sql, TransactionSql } from "postgres";

type Purpose = "login" | "register";
type Reservation = { allowed: true; pair: string; account?: string };
type Decision = Reservation | { allowed: false; reason: "source" | "account" | "invite" };

async function charge(sql: TransactionSql, email: string, source: string, purpose: string, max: number, minutes = 15) {
  const [bucket] = await sql<{ window: string }[]>`insert into glow.auth_attempts as a (email, source, purpose, started_at, attempts)
    values (${email}, ${source}, ${purpose}, now(), 1)
    on conflict (email,source,purpose) do update set
      attempts = case when a.started_at <= now() - make_interval(mins => ${minutes}) then 1 else a.attempts + 1 end,
      started_at = case when a.started_at <= now() - make_interval(mins => ${minutes}) then now() else a.started_at end
    where a.attempts < ${max} or a.started_at <= now() - make_interval(mins => ${minutes})
    returning started_at::text as window`;
  return bucket?.window;
}

export function reserveAuthAttempt(db: Sql, email: string, source: string, purpose: Purpose, invite = ""): Promise<Decision> {
  return db.begin(async sql => {
    await sql`delete from glow.auth_attempts where started_at < now() - interval '7 days'`;
    await sql`delete from glow.sessions where expires_at < now() - interval '1 day'`;
    if (!await charge(sql, "", source, "ip", 60)) return { allowed: false, reason: "source" };
    const pair = await charge(sql, email, source, purpose, 10);
    if (!pair) return { allowed: false, reason: "source" };

    if (purpose === "login") {
      // Reserve a failure slot before verifying the credential. A successful check
      // returns its slot without erasing other failures or holding a DB connection during scrypt.
      const account = await charge(sql, email, "", "login-account", 30, 60);
      return account ? { allowed: true, pair, account } : { allowed: false, reason: "account" };
    }
    if (invite && !await charge(sql, createHash("sha256").update(invite).digest("hex"), "", "invite-code", 10))
      return { allowed: false, reason: "invite" };
    return { allowed: true, pair };
  });
}

export async function recordLoginSuccess(sql: TransactionSql, email: string, source: string, attempt: Reservation) {
  // Match the original windows so a delayed response cannot subtract from a new one.
  await sql`update glow.auth_attempts set attempts = attempts - 1
    where email = ${email} and source = ${source} and purpose = 'login'
      and started_at = ${attempt.pair}::timestamptz and attempts > 0`;
  await sql`update glow.auth_attempts set attempts = attempts - 1
    where email = ${email} and source = '' and purpose = 'login-account'
      and started_at = ${attempt.account ?? null}::timestamptz and attempts > 0`;
}
