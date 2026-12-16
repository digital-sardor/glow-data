// Выполняет SQL из stdin в облачной тестовой базе (Supabase glow-data-test) и печатает ответ так же,
// как локальный psql -At. Вызывается из scripts/local-db.mjs при DEMO_TARGET=cloud.
//   — запросы внутри кабинета («set local role glow_app») идут ролью приложения через пул соединений
//     (CLOUD_APP_DATABASE_URL из .env.local);
//   — служебные запросы идут через вход Supabase CLI. Значения ключей и паролей не печатаются.
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const ref = process.env.CLOUD_SUPABASE_REF || "omvegxoyyvfyorehybag";
const input = await new Promise(resolve => {
  let text = ""; process.stdin.setEncoding("utf8");
  process.stdin.on("data", chunk => { text += chunk; }).on("end", () => resolve(text));
});
const cell = value => value === null || value === undefined ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);

if (/set local role glow_app/i.test(input)) {
  if(ref!=="omvegxoyyvfyorehybag")throw Error("For another target use its dedicated maintenance client.");
  const url = process.env.CLOUD_APP_DATABASE_URL;
  if (!url) throw new Error("CLOUD_APP_DATABASE_URL is required");
  const { default: postgres } = await import("postgres");
  const sql = postgres(url, { max: 1, prepare: false, onnotice: () => {}, connect_timeout: 15 });
  const text = input.replace(/\\g\s+\/dev\/null/g, ";").replace(/set local role glow_app\s*;/gi, "");
  try {
    const result = await sql.unsafe(text);
    const sets = Array.isArray(result) && Array.isArray(result[0]) ? result : [result];
    const last = [...sets].reverse().find(set => set.length && set.columns?.length && !("set_config" in set[0]));
    if (last) process.stdout.write(last.map(row => Object.values(row).map(cell).join("|")).join("\n"));
  } finally { await sql.end({ timeout: 5 }); }
} else {
  const dir = mkdtempSync(join(tmpdir(), "glow-cloud-"));
  try {
    const file = join(dir, "q.sql");
    writeFileSync(file, input, { mode: 0o600 });
    const out = execFileSync("npx", ["--yes", "supabase@latest", "db", "query", `--remote=${ref}`, "--file", file, "--yes"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], maxBuffer: 64 * 1024 * 1024 });
    const start = out.indexOf("{");
    const parsed = JSON.parse(out.slice(start));
    if (parsed.error) throw new Error(String(parsed.error).slice(0, 300));
    process.stdout.write((parsed.rows ?? []).map(row => Object.values(row).map(cell).join("|")).join("\n"));
  } finally { rmSync(dir, { recursive: true, force: true }); }
}
