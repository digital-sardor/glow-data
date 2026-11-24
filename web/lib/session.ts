import { createHash, randomBytes } from "node:crypto";
import { channel } from "node:diagnostics_channel";
import { AsyncLocalStorage } from "node:async_hooks";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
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

type Account = { email: string; cabinet_id: string };
type CabinetRead<T> = (sql: TransactionSql, account: { email: string }, token: string) => Promise<T>;
type PageTransaction = { sql: TransactionSql; account: { email: string }; token: string; active: boolean };

// React owns this cell for one server render. Actions and route handlers without a render cache
// get a new cell. Session identity always comes from the cookie and the database.
const sessionReads = cache(() => new Map<string, Promise<Account | undefined>>());
const pageTransaction = new AsyncLocalStorage<PageTransaction>();
// Optional local counters carry no request or account data.
const transactionEvent = channel("glow.cabinet.transaction");
const lookupEvent = channel("glow.cabinet.session-lookup");

function sessionAccount(sql: TransactionSql, token: string) {
  const accounts = sessionReads();
  let pending = accounts.get(token);
  if (!pending) {
    if (lookupEvent.hasSubscribers) lookupEvent.publish(null);
    pending = sql<Account[]>`select a.email, a.cabinet_id from glow.sessions s
      join glow.accounts a on a.id = s.account_id
      where s.digest = ${digest(token)} and s.expires_at > now()`.then(rows => rows[0]);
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
    if (transactionEvent.hasSubscribers) transactionEvent.publish(null);
    const account = await sessionAccount(sql, token);
    if (!account) return null;
    await sql`select set_config('glow.cabinet_id', ${account.cabinet_id}, true)`;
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
