import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import postgres, { type TransactionSql } from "postgres";
import { authSource } from "./auth-source";
import { isAdminFormOrigin } from "./admin-origin";

const cookieName = "glow_owner_session";
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
let connection: ReturnType<typeof postgres> | undefined;
function database() {
  const url = process.env.ADMIN_DATABASE_URL;
  // Через пул соединений Supabase имя пользователя выглядит как «glow_admin.<проект>» — это та же роль.
  const user = url ? new URL(url).username : "";
  if (!url || (user !== "glow_admin" && !user.startsWith("glow_admin."))) throw new Error("Подключение панели не настроено.");
  return connection ??= postgres(url, { max: process.env.VERCEL ? 2 : 4, prepare: false, idle_timeout: process.env.VERCEL ? 15 : 20, connect_timeout: 5, onnotice() {} });
}

export async function inAdmin<T>(read: (sql: TransactionSql, email: string) => Promise<T>): Promise<T> {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token || !/^[0-9a-f]{64}$/.test(token)) redirect("/admin/login");
  return await database().begin(async sql => {
    await sql`select set_config('admin.session_digest',${digest(token)},true)`;
    const [row] = await sql`select admin.identity() as email`;
    if (!row.email) redirect("/admin/login");
    return read(sql, row.email);
  }) as T;
}

export async function requireAdminFormOrigin() {
  const request = await headers();
  if (!isAdminFormOrigin(request.get("origin"), request.get("host"), request.get("sec-fetch-site"))) {
    throw new Error("Запрос отклонён. Откройте панель и повторите действие.");
  }
}

export async function authenticateOwner(mode: "setup" | "login", identifier: string, password: string, code = "") {
  if (password.length < 12 || password.length > 128) return "invalid";
  const token = randomBytes(32).toString("hex");
  const sql = database();
  const secret = digest(password);
  const [row] = mode === "setup"
    ? await sql`select case when admin.setup(${digest(identifier)},${secret},${digest(token)},${code}) then 'ok' else 'invalid' end as status`
    : await sql`select admin.sign_in(${identifier},${secret},${digest(token)},${code},${await authSource()}) as status`;
  if (row.status === "ok") {
    (await cookies()).set(cookieName, token, { path: "/admin", httpOnly: true, sameSite: "strict",
      secure: process.env.NODE_ENV === "production" || process.env.SESSION_COOKIE_SECURE === "true", maxAge: 43200 });
  }
  return row.status as "ok" | "invalid" | "limited" | "limited_account" | "limited_otp" | "otp" | "otp_invalid";
}

export async function endOwnerSession() {
  await inAdmin(async sql => { await sql`select admin.sign_out()`; });
  (await cookies()).set(cookieName, "", { path: "/admin", maxAge: 0, httpOnly: true, sameSite: "strict" });
}

/** Server instrumentation writes only an operational category, even before sign-in. */
export async function recordAdminError(code: string) {
  await database()`select admin.record_error(${code})`;
}

export async function configureOwnerOtp(password: string, secret: string | null, code: string) {
  return inAdmin(async sql => {
    const [row] = await sql`select admin.configure_otp(${digest(password)},${secret},${code}) as ok`;
    return row.ok as boolean;
  });
}
