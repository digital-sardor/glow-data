import { pageRead } from "./page-read";
import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import type { TransactionSql } from "postgres";
import { hadSession, inCabinet } from "./session";

export type FormState = { error: string; saved?: boolean; notice?: string };
export class InputError extends Error {}

export function identifier(value: string) {
  return /^[a-f\d]{8}(-[a-f\d]{4}){3}-[a-f\d]{12}$/i.test(value);
}

export function requireId(value: string) {
  if (!identifier(value)) notFound();
  return value;
}

export function field(data: FormData, key: string, maximum = 1000, required = false) {
  const raw = data.get(key);
  const value = typeof raw === "string" ? raw.trim() : "";
  if (value.length > maximum || (required && !value)) {
    throw new InputError("Заполните обязательные поля и проверьте длину текста.");
  }
  return value;
}

export function formId(data: FormData, key: string, required = true) {
  const value = field(data, key, 36, required);
  if (!value && !required) return null;
  if (!identifier(value)) throw new InputError("Выбранная запись не найдена.");
  return value;
}

export function validDay(value: string) {
  if (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function dayField(data: FormData, key: string, required = true) {
  const value = field(data, key, 10, required);
  if (!value && !required) return null;
  if (!validDay(value)) throw new InputError("Проверьте дату.");
  return value;
}

export function timeField(data: FormData, key: string) {
  const value = field(data, key, 5, true);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new InputError("Проверьте время.");
  return value;
}

export function dateWindow(data: FormData) {
  const from = dayField(data, "from", false);
  const to = dayField(data, "to", false);
  if ((from && !to) || (!from && to) || (from && to && to < from)) {
    throw new InputError("Укажите обе границы окна в правильном порядке.");
  }
  return { from, to };
}

export async function cabinet<T>(query: (sql: TransactionSql) => Promise<T>) {
  const result = await inCabinet(query);
  if (result === null) redirect(await hadSession() ? "/login?expired=1" : "/login");
  return result;
}

export async function mutate(work: (sql: TransactionSql) => Promise<string | { notice: string }>): Promise<FormState> {
  let next: Awaited<ReturnType<typeof work>>;
  try {
    next = await cabinet(async sql => {
      await sql`select glow.lock_cabinet()`;
      return work(sql);
    });
  } catch (error) {
    if (error instanceof InputError) return { error: error.message };
    const database = error as { code?: string; message?: string };
    if (database.code === "P0001") return { error: database.message ?? "Действие не выполнено." };
    if (database.code === "23503") return { error: "Запись не найдена в вашем кабинете." };
    if (database.code === "23505") return { error: "Такая запись уже есть." };
    throw error;
  }
  if (typeof next !== "string") return { error: "", saved: true, notice: next.notice };
  revalidatePath("/cabinet", "layout");
  redirect(next);
}

export async function serviceByName(sql: TransactionSql, name: string) {
  if (!name) return null;
  const [existing] = await sql<{ id: string }[]>`select id from glow.services where name = ${name}`;
  if (existing) return existing.id;
  const [created] = await sql<{ id: string }[]>`insert into glow.services (name) values (${name}) returning id`;
  return created.id;
}

export { dateShort, dateText, windowText } from "./dates";

export function whole(data: FormData, key: string, options: { min?: number; max?: number; optional?: boolean; label?: string } = {}) {
  const value = field(data, key, 16, !options.optional);
  if (options.optional && !value) return 0;
  const amount = Number(value);
  // Потолок одной операции — 1 млрд сум: защита от лишних нулей, которые ломают отчёты.
  const min = options.min ?? 0, max = options.max ?? 1_000_000_000;
  if (!/^[0-9]+$/.test(value) || !Number.isSafeInteger(amount) || amount < min || amount > max) {
    const range = amount > max && max === 1_000_000_000
      ? "не больше 1 000 000 000 сум за одну операцию. Проверьте, нет ли лишнего нуля"
      : `целое число от ${min.toLocaleString("ru-RU")} до ${max.toLocaleString("ru-RU")}`;
    throw new InputError(options.label ? `${options.label}: ${amount > max && max === 1_000_000_000 ? "" : "введите "}${range}.` : `${amount > max && max === 1_000_000_000 ? "Сумма — " : "Введите "}${range}.`);
  }
  return amount;
}

export const money = (sum: string | number | bigint) => { const value = BigInt(sum), minus = value < BigInt(0); return `${minus ? "−" : ""}${(minus ? -value : value).toLocaleString("ru-RU")} сум`; }; // минус — «−»

export const paymentMethods = { cash: "Наличные", transfer: "Перевод", card: "Карта", unspecified: "Не указан" } as const;

export function paymentMethod(data: FormData) {
  const method = field(data, "method", 20, true);
  if (!Object.hasOwn(paymentMethods, method)) throw new InputError("Выберите способ оплаты.");
  return method;
}

export const businessClock = pageRead(async function businessClock(sql: TransactionSql) {
  const [clock] = await sql<{ day: string; time: string }[]>`
    select glow.business_date()::text as day, to_char(now() at time zone 'Asia/Tashkent', 'HH24:MI') as time`;
  return clock;
});
