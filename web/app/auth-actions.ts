"use server";

import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { redirect } from "next/navigation";
import { authSource } from "../lib/auth-source";
import { db } from "../lib/db";
import { endSession, newSession, saveCookie } from "../lib/session";

function derive(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (error, key) => error ? reject(error) : resolve(key));
  });
}
const invalid = "Не удалось войти. Проверьте почту и пароль.";
const dummySalt = "649871194156d8d953230a20d5f482af";
type Result = { error: string };

function credentials(data: FormData) {
  const email = data.get("email"), password = data.get("password");
  if (typeof email !== "string" || typeof password !== "string") return null;
  const address = email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) || address.length > 254 ||
      password.length < 12 || password.length > 128) return null;
  return { email: address, password };
}

const busy = { error: "Слишком много попыток. Попробуйте через 15 минут." };

async function allowAttempt(email: string, source: string, purpose: "register" | "login") {
  return db().begin(async sql => {
    await sql`delete from glow.auth_attempts where started_at < now() - interval '7 days'`;
    await sql`delete from glow.sessions where expires_at < now() - interval '1 day'`;
    const charge = async (address: string, group: string, max: number) => {
      const [bucket] = await sql`insert into glow.auth_attempts as a (email, source, purpose, started_at, attempts)
        values (${address}, ${source}, ${group}, now(), 1)
        on conflict (email,source,purpose) do update set
          attempts = case when a.started_at <= now() - interval '15 minutes' then 1 else least(a.attempts + 1, ${max + 1}) end,
          started_at = case when a.started_at <= now() - interval '15 minutes' then now() else a.started_at end
        returning attempts`;
      return bucket.attempts <= max;
    };
    return await charge("", "ip", 60) && await charge(email, purpose, 10);
  });
}

export async function register(_: Result, data: FormData): Promise<Result> {
  const input = credentials(data);
  if (!input) return { error: "Укажите почту и пароль длиной от 12 до 128 символов." };
  const rawInvite = data.get("invite");
  const invite = typeof rawInvite === "string" ? rawInvite.trim() : "";
  if (invite && !/^[a-f0-9]{36}$/.test(invite)) return { error: "Ссылка приглашения недействительна." };
  if (!await allowAttempt(input.email, await authSource(), "register")) return busy;
  const salt = randomBytes(16).toString("hex");
  const key = await derive(input.password, salt);
  let token: string;
  try {
    token = await db().begin(async sql => {
      const [account] = await sql<{ id: string }[]>`select glow.panel_register(
        ${input.email}, ${salt + ":" + key.toString("hex")}, ${invite}) as id`;
      return newSession(sql, account.id);
    });
  } catch (error) {
    const { code } = error as { code?: string };
    if (code === "P3101") return { error: invite
      ? "Приглашение недействительно, истекло или уже использовано."
      : "Регистрация по приглашению. Попросите владельца Glow Data прислать ссылку." };
    if (code === "23505")
      return { error: "Не удалось создать кабинет с этой почтой. Попробуйте войти." };
    throw error;
  }
  await saveCookie(token);
  redirect("/welcome");
}

export async function login(_: Result, data: FormData): Promise<Result> {
  const input = credentials(data);
  if (!input) return { error: invalid };
  const sql = db();
  const source = await authSource();
  if (!await allowAttempt(input.email, source, "login")) return busy;
  const [account] = await sql`select id, password_hash from glow.accounts where email = ${input.email}`;
  const [salt, stored] = (account?.password_hash ?? dummySalt + ":" + "00".repeat(64)).split(":");
  const given = await derive(input.password, salt);
  if (!timingSafeEqual(given, Buffer.from(stored, "hex")) || !account) return { error: invalid };
  const token = await sql.begin(async tx => {
    const [access] = await tx<{ allowed: boolean }[]>`select glow.panel_login_allowed(${account.id}) as allowed`;
    if (!access.allowed) return null;
    await tx`delete from glow.auth_attempts where email = ${input.email} and source = ${source} and purpose = 'login'`;
    return newSession(tx, account.id);
  });
  if (!token) return { error: "Вход в кабинет приостановлен. Свяжитесь с владельцем Glow Data." };
  await saveCookie(token);
  redirect("/cabinet");
}

export async function logout() {
  await endSession();
  redirect("/login");
}
