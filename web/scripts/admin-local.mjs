import { readFileSync } from "node:fs";
import { parseEnv } from "node:util";
import postgres from "postgres";

// Maintenance commands run on this Mac against the local Docker database only.
export function maintenance(database = "glow") {
  const env = parseEnv(readFileSync(new URL("../../infra/.env.local", import.meta.url), "utf8"));
  return postgres({ host: "127.0.0.1", port: 54333, database, user: "postgres",
    password: env.POSTGRES_PASSWORD, max: 1, onnotice() {}, prepare: false });
}

export function localPanel() {
  const url = new URL(process.env.ADMIN_DATABASE_URL);
  if (url.hostname !== "127.0.0.1" || url.port !== "54333" || url.username !== "glow_admin")
    throw new Error("Нужна локальная роль панели.");
  return postgres(url.href, { max: 2, onnotice() {}, prepare: false });
}
