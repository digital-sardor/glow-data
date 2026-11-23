import type { TransactionSql } from "postgres";

export const importLimit = 100;
export const importTextLimit = 24_000;

type Contact = { name: string; phone: string };
type ImportRow = Contact & { line: number; status: "ready" | "duplicate" | "invalid"; reason?: string };

function phoneKey(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 9) return "998" + digits;
  if (digits.startsWith("00998") && digits.length === 14) return digits.slice(2);
  return digits;
}

function inputRows(text: string) {
  const lines = text.split(/\r?\n/u).flatMap((line, index) =>
    line.trim() ? [{ value: line.trim(), line: index + 1 }] : []);
  if (lines.length > importLimit) throw new Error("Вставьте до 100 клиентов за один раз.");
  return lines;
}

export function reviewContacts(text: string, existing: string[]): ImportRow[] {
  if (text.length > importTextLimit) throw new Error("Список слишком длинный.");
  const seen = new Set(existing.map(phoneKey).filter(Boolean));

  return inputRows(text).map(({ value, line }) => {
    // A number starts at a separator. A leading plus can also separate the name.
    const match = /^(.*?)(?:[\s,;|]+|(?=\+))(\+?[\d(][\d()\s-]*)$/u.exec(value);
    const name = match?.[1]?.trim() ?? value;
    const phone = match?.[2]?.trim() ?? "";
    const key = phoneKey(phone);
    const digits = phone.replace(/\D/g, "").length;
    if (!match || !/\p{L}/u.test(name) || name.length > 160 || phone.length > 64 || digits < 5 || digits > 15) {
      return { line, name: name.slice(0, 160), phone: phone.slice(0, 64), status: "invalid", reason: "Проверьте имя и телефон" };
    }
    if (seen.has(key)) return { line, name, phone, status: "duplicate", reason: "Этот телефон уже есть" };
    seen.add(key);
    return { line, name, phone, status: "ready" };
  });
}

export async function readImport(sql: TransactionSql, text: string) {
  const phones = await sql<{ phone: string }[]>`select phone from glow.clients where phone <> ''`;
  return reviewContacts(text, phones.map(({ phone }) => phone));
}

export async function writeImport(sql: TransactionSql, text: string) {
  await sql`select glow.lock_cabinet()`;
  const rows = await readImport(sql, text);
  const contacts = rows.flatMap(({ status, name, phone }) => status === "ready" ? [{ name, phone }] : []);
  if (!contacts.length) return 0;
  const created = await sql`insert into glow.clients ${sql(contacts, "name", "phone")} returning id`;
  return created.length;
}
