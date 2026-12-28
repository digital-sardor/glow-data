import { createHash, createHmac, randomBytes } from "node:crypto";
import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { TransactionSql } from "postgres";
import { authDb, db, validationDb } from "./db";

const cookieName = "glow_session";
const lifetimeSeconds = 60 * 60 * 24 * 7;

export function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function newSession(sql: TransactionSql, accountId: string) {
  const token = randomBytes(32).toString("hex");
  await sql`insert into glow.sessions (digest, account_id, expires_at)
    values (${digest(token)}, ${accountId}, now() + interval '7 days')`;
  return token;
}

// Public change marker only. Never used for authorization or as a session credential.
export const sessionMarker = (token: string) => createHmac("sha256",token).update("glow.view.v1").digest("hex");
export async function currentSessionMarker() {
  const token = (await cookies()).get(cookieName)?.value;
  return token ? sessionMarker(token) : null;
}

export async function saveCookie(token: string) {
  (await cookies()).set("glow_view", sessionMarker(token), {
    path:"/", sameSite:"lax", maxAge:lifetimeSeconds,
    secure:process.env.NODE_ENV==="production" || process.env.SESSION_COOKIE_SECURE==="true",
  });
  (await cookies()).set(cookieName, token, {
    path: "/", httpOnly: true, sameSite: "lax", maxAge: lifetimeSeconds,
    secure: process.env.NODE_ENV === "production" || process.env.SESSION_COOKIE_SECURE === "true",
  });
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await authDb()`delete from glow.sessions where digest = ${digest(token)}`;
  jar.delete(cookieName);
  jar.delete("glow_view");
}

/** Есть ли в браузере кука входа (возможно, уже недействительная): тогда при отказе пишем «Вы вышли из кабинета». */
export async function hadSession() {
  return Boolean((await cookies()).get(cookieName)?.value);
}

type Account = { email: string; cabinet_id: string };
type CabinetRead<T> = (sql: TransactionSql, account: { email: string }, token: string) => Promise<T>;
type PageTransaction = { sql: TransactionSql; account: { email: string }; token: string; active: boolean };

// React owns this cell for one server render. Actions and route handlers without a render cache
// get a new cell. Session identity always comes from the cookie and the database.
const sessionReads = cache(() => new Map<string, Promise<Account | undefined>>());
const pageTransaction = new AsyncLocalStorage<PageTransaction>();

function sessionAccount(sql: TransactionSql, token: string, accounts: ReturnType<typeof sessionReads>) {
  let pending = accounts.get(token);
  if (!pending) {
    pending = sql<Account[]>`select a.email, a.cabinet_id,
      set_config('glow.cabinet_id', a.cabinet_id::text, true) as scope
      from glow.session_identity(${digest(token)}) a`.then(rows => rows[0]);
    accounts.set(token, pending);
  }
  return pending;
}

export async function inCabinet<T>(read: CabinetRead<T>): Promise<T | null> {
  const page = pageTransaction.getStore();
  if (page?.active) return read(page.sql, page.account, page.token);
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null;
  return await db().begin(async sql => {
    // The first lookup binds the verified cabinet in the same round trip.
    // A second transaction in this render must bind its own connection.
    const accounts = sessionReads();
    const reused = accounts.has(token);
    const account = await sessionAccount(sql, token, accounts);
    if (!account) return null;
    if (reused) await sql`select set_config('glow.cabinet_id', ${account.cabinet_id}, true)`;
    return read(sql, { email: account.email }, token);
  }) as T | null;
}

// Only page loaders create an ambient transaction. Await every loader before returning the
// rendered slots. Later React work and server actions open their own scoped transactions.
export function loadCabinetPage<P, T>(load: (props: P) => Promise<T>) {
  return async (props: P) => {
    const result = await inCabinet(async (sql, account, token) => {
      const scope = { sql, account, token, active: true };
      try {
        return { value: await pageTransaction.run(scope, load, props) };
      } finally {
        scope.active = false;
      }
    });
    if (!result) redirect(await hadSession() ? "/login?expired=1" : "/login");
    return result.value;
  };
}

// The cache only knows the fingerprint. Validate every entry against the
// same live identity and cabinet restrictions that protect ordinary reads.
export async function directoryTickets(fingerprints: string[]) {
  const checks = await validationDb()<{ ticket: string | null }[]>`
    select ticket from glow.directory_tickets(${fingerprints}::text[]) order by position_no`;
  return checks.map(row => row.ticket);
}
