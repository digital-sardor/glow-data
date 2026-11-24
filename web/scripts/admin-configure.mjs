import { randomBytes } from "node:crypto";
import { appendFileSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import { maintenance } from "./admin-local.mjs";

const infra = new URL("../../infra/.env.local", import.meta.url);
const web = new URL("../.env.local", import.meta.url);
const read = path => parseEnv(readFileSync(path, "utf8"));
const password = read(infra).ADMIN_PASSWORD ?? randomBytes(32).toString("hex");
if (!/^[a-f0-9]{64}$/.test(password)) throw new Error("Неподходящий формат локального ключа.");
const url = new URL("postgresql://glow_admin@127.0.0.1:54333/glow");
url.password = password;
if (read(web).ADMIN_DATABASE_URL && read(web).ADMIN_DATABASE_URL !== url.href)
  throw new Error("Настройки роли в локальных файлах различаются.");
const sql = maintenance();
try {
  if (!read(infra).ADMIN_PASSWORD) appendFileSync(infra, "\nADMIN_PASSWORD=" + password + "\n");
  // This utility accepts only a generated hexadecimal secret, never user input.
  await sql.unsafe("alter role glow_admin password '" + password + "'");
  if (!read(web).ADMIN_DATABASE_URL) appendFileSync(web, "\nADMIN_DATABASE_URL=" + url.href + "\n");
  console.log("Локальное подключение панели настроено.");
} catch { process.exitCode = 1; console.error("Не удалось настроить роль. Сначала примените миграцию."); }
finally { await sql.end(); }
