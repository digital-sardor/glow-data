import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));

export function query(input) {
  // DEMO_TARGET=cloud: тот же вызов уходит в облачную тестовую базу (см. scripts/cloud-sql.mjs).
  if (process.env.DEMO_TARGET === "cloud")
    return execFileSync(process.execPath, [fileURLToPath(new URL("./cloud-sql.mjs", import.meta.url))],
      { cwd: root, input, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }).trim();
  return execFileSync("docker", ["compose", "--env-file", "infra/.env.local", "-f", "infra/compose.yaml",
    "exec", "-T", "db", "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "glow"],
    { cwd: root, input, encoding: "utf8" }).trim();
}
