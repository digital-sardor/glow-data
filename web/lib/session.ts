import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import type { TransactionSql } from "postgres";
import { db } from "./db";

const cookieName = "glow_session";
const lifetimeSeconds = 60 * 60 * 24 * 7;

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function newSession(sql: TransactionSql, accountId: string) {
  const token = randomBytes(32).toString("hex");
  await sql`insert into glow.sessions (digest, account_id, expires_at)
    values (${digest(token)}, ${accountId}, now() + interval '7 days')`;
  return token;
}

export async function saveCookie(token: string) {
  (await cookies()).set(cookieName, token, {
    path: "/", httpOnly: true, sameSite: "lax", maxAge: lifetimeSeconds,
    secure: process.env.NODE_ENV === "production" || process.env.SESSION_COOKIE_SECURE === "true",
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await db()`delete from glow.sessions where digest = ${digest(token)}`;
  jar.delete(cookieName);
}

/** Есть ли в браузере кука входа (возможно, уже недействительная): тогда при отказе пишем «Вы вышли из кабинета». */
export async function hadSession() {
  return Boolean((await cookies()).get(cookieName)?.value);
}

// The transaction owns both the session lookup and the tenant context.
// No cabinet identifier comes from a URL, form, or client header.
export async function inCabinet<T>(
  read: (sql: TransactionSql, account: { email: string }, token: string) => Promise<T>,
): Promise<T | null> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return await db().begin(async sql => {
    const [account] = await sql`select a.email, a.cabinet_id from glow.sessions s
      join glow.accounts a on a.id = s.account_id
      where s.digest = ${digest(token)} and s.expires_at > now()`;
    if (!account) return null;
    await sql`select set_config('glow.cabinet_id', ${account.cabinet_id}, true)`;
    return await read(sql, { email: account.email }, token);
  }) as T | null;
}
