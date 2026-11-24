import { readFile } from "node:fs/promises";
import { maintenance } from "./admin-local.mjs";

const sql = maintenance();
try {
  await sql.unsafe(await readFile(new URL("../../infra/n3-admin.sql", import.meta.url), "utf8")).simple();
  console.log("Локальная миграция панели применена.");
} catch (error) {
  console.error("Миграция не применена.", error.code, error.message, error.position ?? "");
  process.exitCode = 1;
} finally {
  await sql.end();
}
