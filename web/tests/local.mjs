import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, webkit } from "playwright";

export const root = fileURLToPath(new URL("../../", import.meta.url));
export const base = new URL(process.env.TEST_BASE_URL || "http://127.0.0.1:3000");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname));

export function query(input) {
  return execFileSync("docker", ["compose", "--env-file", "infra/.env.local", "-f", "infra/compose.yaml",
    "exec", "-T", "db", "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "glow"],
    { cwd: root, input, encoding: "utf8" }).trim();
}

export function cleanCabinet(email) {
  assert.match(email, /^[a-z\d-]+@example\.test$/);
  query(`begin;
    set local session_replication_role = replica;
    create temp table remove_cabinet on commit drop as select id, cabinet_id from glow.accounts where email='${email}';
    delete from glow.sessions where account_id in (select id from remove_cabinet);
    delete from glow.auth_attempts where email='${email}';
    ${["photos", "agreements", "stock_movements", "charges", "payments", "visits", "appointments",
      "plan_steps", "plans", "batches", "products", "services", "clients", "accounts"]
      .map(table => `delete from glow.${table} where cabinet_id in (select cabinet_id from remove_cabinet);`).join("\n")}
    delete from glow.cabinets where id in (select cabinet_id from remove_cabinet);
    commit;`);
}

export const browserForTest = () => process.env.TEST_BROWSER === "webkit"
  ? webkit.launch()
  : chromium.launch({ channel: "chrome" });

export const mobileContext = browser => browser.newContext({
  baseURL: base.href, viewport: { width: 440, height: 956 }, isMobile: true, hasTouch: true,
  locale: "ru-RU", timezoneId: "Asia/Tashkent",
});

export const credentials = label => ({
  email: `test-${label}-${randomUUID()}@example.test`,
  password: randomBytes(24).toString("hex"),
});

export async function authenticate(page, user, creating = true) {
  await page.goto(creating ? "/register" : "/login");
  await page.getByLabel("Почта").fill(user.email);
  await page.getByLabel("Пароль", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: creating ? "Создать кабинет" : "Войти", exact: true }).click();
  await page.waitForURL("**/cabinet");
  await page.getByRole("heading", { name: "Сегодня", exact: true }).waitFor();
}

export async function checkMobile(page, name) {
  assert.deepEqual(await page.evaluate(() => [
    innerWidth, document.documentElement.scrollWidth <= innerWidth,
  ]), [440, true], name);
  if (process.env.TEST_SCREENSHOT_DIR) {
    await mkdir(process.env.TEST_SCREENSHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.TEST_SCREENSHOT_DIR, `${name}.png`), fullPage: true });
  }
}
