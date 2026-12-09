// Готовит файлы входа (Playwright storageState) для проверяющих агентов:
//   <scratch>/state-demo.json, state-empty.json, state-long.json — кабинеты (вымышленные);
//   <scratch>/state-admin.json — панель владельца (временная учётка, 12 часов).
// Пароли не печатаются. Запуск из корня: node --env-file=web/.env.local ops/night-design-2026-12-10/sessions.mjs [BASE]
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "../../web/node_modules/playwright/index.mjs";

const root = new URL("../../", import.meta.url).pathname;
const BASE = process.argv[2] || process.env.BASE || "http://127.0.0.1:3100";
const out = process.env.SHOOT_SCRATCH || "/private/tmp/claude-501/s/338531585455/scratchpad/sessions";
mkdirSync(out, { recursive: true });
const q = (sql) => execFileSync("docker", ["compose", "--env-file", "infra/.env.local", "-f", "infra/compose.yaml",
  "exec", "-T", "db", "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "glow"], { cwd: root, input: sql, encoding: "utf8" }).trim();

const accounts = {
  demo: [process.env.DEMO_CABINET_EMAIL, process.env.DEMO_CABINET_PASSWORD],
  empty: [process.env.NIGHT_EMPTY_EMAIL, process.env.NIGHT_EMPTY_PASSWORD],
  long: [process.env.NIGHT_LONG_EMAIL, process.env.NIGHT_LONG_PASSWORD],
};
const browser = await chromium.launch({ channel: "chrome" });
for (const [name, [email, password]] of Object.entries(accounts)) {
  const ctx = await browser.newContext({ baseURL: BASE });
  const page = await ctx.newPage();
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await page.waitForURL("**/cabinet", { timeout: 90000 });
  await ctx.storageState({ path: join(out, `state-${name}.json`) });
  await ctx.close();
}
await browser.close();

const token = randomBytes(32).toString("hex");
const email = "review-" + randomUUID() + "@example.test";
q(`with account as (insert into admin.owners(email) values('${email}') returning id)
   insert into admin.sessions(digest,owner_id,expires_at) select '${createHash("sha256").update(token).digest("hex")}',id,now()+interval '12 hours' from account;`);
const host = new URL(BASE).hostname;
writeFileSync(join(out, "state-admin.json"), JSON.stringify({ cookies: [{ name: "glow_owner_session", value: token, domain: host, path: "/admin", expires: Math.floor(Date.now() / 1000) + 43200, httpOnly: true, secure: false, sameSite: "Strict" }], origins: [] }));
console.log("Файлы входа: " + out);
