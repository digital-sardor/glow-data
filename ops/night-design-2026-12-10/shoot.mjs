// Съёмка экранов Glow Data по матрице устройств, тем и движков + ключевые состояния.
// Запуск из корня репозитория (Node 22):
//   node --env-file=web/.env.local ops/night-design-2026-12-10/shoot.mjs --out before --set core [--states] [--only today,clients] [--engines chromium,webkit]
// BASE — рабочая сборка (npm run fast, :3100), KIT_BASE — dev-сервер для /ui-kit (:3000).
// Наборы: quick (390 и 1728×990, chromium), core (то же + WebKit), matrix (все устройства chromium + основные WebKit).
import { execFileSync } from "node:child_process";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium, webkit } from "../../web/node_modules/playwright/index.mjs";

const here = new URL(".", import.meta.url).pathname;
const root = new URL("../../", import.meta.url).pathname;
const arg = (name, fallback) => { const i = process.argv.indexOf("--" + name); return i < 0 ? fallback : (process.argv[i + 1] ?? true); };
const flag = (name) => process.argv.includes("--" + name);
const OUT = join(here, arg("out", "before"));
const SET = arg("set", "quick");
const ONLY = arg("only", "") ? String(arg("only")).split(",") : null;
const SKIP_PAGES = flag("states-only");
const BASE = process.env.BASE || "http://127.0.0.1:3100";
const KIT_BASE = process.env.KIT_BASE || "http://127.0.0.1:3000";
const WORKERS = Number(arg("workers", 4));
const scratch = process.env.SHOOT_SCRATCH || "/private/tmp/claude-501/s/338531585455/scratchpad/shoot-auth";
mkdirSync(scratch, { recursive: true });
mkdirSync(OUT, { recursive: true });

const routes = JSON.parse(readFileSync(join(here, "routes.json"), "utf8"));
const q = (sql) => execFileSync("docker", ["compose", "--env-file", "infra/.env.local", "-f", "infra/compose.yaml",
  "exec", "-T", "db", "psql", "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-U", "postgres", "-d", "glow"], { cwd: root, input: sql, encoding: "utf8" }).trim();

export const DEVICES = {
  "390": { w: 390, h: 844, dpr: 2, mobile: true },
  "393": { w: 393, h: 852, dpr: 2, mobile: true },
  "430": { w: 430, h: 932, dpr: 2, mobile: true },
  "375": { w: 375, h: 667, dpr: 2, mobile: true },
  "320": { w: 320, h: 568, dpr: 2, mobile: true },
  "ipad-p": { w: 820, h: 1180, dpr: 2, touch: true },
  "ipad-l": { w: 1180, h: 820, dpr: 2, touch: true },
  "mbp16": { w: 1728, h: 990, dpr: 2 },
  "mbp16-full": { w: 1728, h: 1117, dpr: 2 },
  "mbp14": { w: 1512, h: 945, dpr: 2 },
  "1440": { w: 1440, h: 900, dpr: 2 },
  "1920": { w: 1920, h: 1080, dpr: 1 },
  "2560": { w: 2560, h: 1440, dpr: 1 },
};
const PRIMARY = ["390", "mbp16"];
const plan = {
  quick: { chromium: PRIMARY, webkit: [] },
  core: { chromium: PRIMARY, webkit: PRIMARY },
  matrix: { chromium: Object.keys(DEVICES), webkit: ["390", "375", "430", "mbp16"] },
}[SET];
const engines = String(arg("engines", "chromium,webkit")).split(",").filter((e) => plan[e]?.length);
const THEMES = ["light", "dark"];

// ---------- входы ----------
const digest = (v) => createHash("sha256").update(v).digest("hex");
let adminToken = null, adminEmail = null;
function adminSession() {
  if (adminToken) return adminToken;
  adminToken = randomBytes(32).toString("hex");
  adminEmail = "shoot-" + randomUUID() + "@example.test";
  q(`with account as (insert into admin.owners(email) values('${adminEmail}') returning id)
     insert into admin.sessions(digest,owner_id,expires_at) select '${digest(adminToken)}',id,now()+interval '12 hours' from account;`);
  return adminToken;
}
function dropAdmin() { if (adminEmail) try { q(`delete from admin.owners where email='${adminEmail}';`); } catch {} }

const ACCOUNTS = {
  demo: [process.env.DEMO_CABINET_EMAIL, process.env.DEMO_CABINET_PASSWORD],
  empty: [process.env.NIGHT_EMPTY_EMAIL, process.env.NIGHT_EMPTY_PASSWORD],
  long: [process.env.NIGHT_LONG_EMAIL, process.env.NIGHT_LONG_PASSWORD],
};
const browsers = {};
async function browserFor(engine) {
  return browsers[engine] ??= engine === "webkit" ? webkit.launch() : chromium.launch({ channel: "chrome" });
}
async function stateFor(engine, account) {
  const file = join(scratch, `${engine}-${account}-${new URL(BASE).port}.json`);
  if (existsSync(file) && Date.now() - statSync(file).mtimeMs < 6 * 3600e3) return file;
  const browser = await browserFor(engine);
  const ctx = await browser.newContext({ baseURL: BASE, locale: "ru-RU", timezoneId: "Asia/Tashkent" });
  const page = await ctx.newPage();
  const [email, password] = ACCOUNTS[account];
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.getByLabel("Почта").fill(email);
  await page.getByLabel("Пароль", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Войти", exact: true }).click();
  await page.waitForURL("**/cabinet", { timeout: 90000 });
  await ctx.storageState({ path: file });
  await ctx.close();
  return file;
}

async function makeContext(engine, deviceKey, theme, auth) {
  const d = DEVICES[deviceKey];
  const browser = await browserFor(engine);
  const base = auth === "kit" ? KIT_BASE : BASE;
  const opts = {
    baseURL: base, viewport: { width: d.w, height: d.h }, deviceScaleFactor: d.dpr,
    hasTouch: Boolean(d.mobile || d.touch), locale: "ru-RU", timezoneId: "Asia/Tashkent",
    colorScheme: theme, reducedMotion: "reduce",
  };
  if (d.mobile && engine === "chromium") opts.isMobile = true;
  if (["demo", "empty", "long"].includes(auth)) opts.storageState = await stateFor(engine, auth);
  const ctx = await browser.newContext(opts);
  await ctx.addInitScript((t) => { try { localStorage.setItem("glow-theme", t); } catch {} }, theme);
  if (auth === "admin") {
    await ctx.addCookies([{ name: "glow_owner_session", value: adminSession(), domain: new URL(BASE).hostname, path: "/admin", httpOnly: true, sameSite: "Strict" }]);
  }
  return ctx;
}

// ---------- кадр ----------
const MAX_H = 7000;
async function settle(page) {
  await page.waitForLoadState("networkidle", { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => document.fonts?.ready).catch(() => {});
  await page.waitForTimeout(350);
}
async function snap(page, file, { full = true } = {}) {
  mkdirSync(join(OUT, file.split("/")[0]), { recursive: true });
  const path = join(OUT, file);
  if (!full) return page.screenshot({ path, type: "jpeg", quality: 72 });
  const h = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0)).catch(() => 0);
  const vw = page.viewportSize().width;
  if (h > MAX_H) return page.screenshot({ path, type: "jpeg", quality: 72, fullPage: true, clip: { x: 0, y: 0, width: vw, height: MAX_H } });
  return page.screenshot({ path, type: "jpeg", quality: 72, fullPage: true });
}
const report = [];
async function shootRoute(page, key, path, label, base) {
  const t0 = Date.now();
  try {
    const res = await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 90000 });
    await settle(page);
    if (path.includes("#")) await page.waitForTimeout(500);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth).catch(() => 0);
    await snap(page, `${key}/${label}.jpg`);
    if (/^(390|mbp16)-/.test(label)) { await page.evaluate(() => window.scrollTo(0, 0)); await snap(page, `${key}/${label}-fold.jpg`, { full: false }); }
    report.push({ key, label, status: res?.status(), overflow, ms: Date.now() - t0 });
  } catch (e) {
    report.push({ key, label, error: String(e.message).slice(0, 200) });
  }
}

// ---------- задания ----------
function pageJobs() {
  const groups = [
    ["demo", routes.cabinet], ["guest", routes.publicRoutes], ["admin", routes.admin], ["guest", routes.adminPublic], ["kit", routes.kit],
  ];
  const jobs = [];
  for (const engine of engines) for (const device of plan[engine]) for (const theme of THEMES) for (const [auth, list] of groups) {
    const items = list.filter(([k]) => !ONLY || ONLY.includes(k));
    if (items.length) jobs.push({ engine, device, theme, auth, items });
  }
  return jobs;
}

async function runPool(jobs, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: WORKERS }, async () => { while (i < jobs.length) await fn(jobs[i++]); }));
}

async function pagesRun() {
  await runPool(pageJobs(), async (job) => {
    const ctx = await makeContext(job.engine, job.device, job.theme, job.auth);
    const page = await ctx.newPage();
    const base = job.auth === "kit" ? KIT_BASE : BASE;
    for (const [key, path] of job.items) await shootRoute(page, key, path, `${job.device}-${job.theme}-${job.engine}`, base);
    await ctx.close();
    process.stdout.write(".");
  });
}

// ---------- состояния ----------
async function statesRun() {
  const longClient = q(`select c.id from glow.clients c join glow.accounts a on a.cabinet_id=c.cabinet_id where a.email='${ACCOUNTS.long[0]}' order by length(c.name) desc limit 1;`);
  const devs = ["390", "mbp16"];
  const jobs = [];
  for (const device of devs) for (const theme of THEMES) {
    jobs.push(async () => { // пустой кабинет
      const ctx = await makeContext("chromium", device, theme, "empty"); const page = await ctx.newPage();
      for (const [k, p] of [["today", "/cabinet"], ["clients", "/cabinet/clients"], ["finances", "/cabinet/finances"], ["analytics", "/cabinet/analytics"], ["stock", "/cabinet/stock"], ["retention", "/cabinet/retention"], ["growth", "/cabinet/growth"], ["settings-services", "/cabinet/settings/services"]])
        await shootRoute(page, "state-empty", p, `${k}-${device}-${theme}`, BASE);
      await ctx.close();
    });
    jobs.push(async () => { // длинные данные
      const ctx = await makeContext("chromium", device, theme, "long"); const page = await ctx.newPage();
      for (const [k, p] of [["today", "/cabinet"], ["clients", "/cabinet/clients"], ["client", "/cabinet/clients/" + longClient], ["stock", "/cabinet/stock"], ["settings-services", "/cabinet/settings/services"]])
        await shootRoute(page, "state-long", p, `${k}-${device}-${theme}`, BASE);
      await ctx.close();
    });
    jobs.push(async () => { // загрузка, офлайн, оверлеи
      const ctx = await makeContext("chromium", device, theme, "demo"); const page = await ctx.newPage();
      const label = `${device}-${theme}`;
      for (const [k, href] of [["clients", "/cabinet/clients"], ["analytics", "/cabinet/analytics"], ["stock", "/cabinet/stock"], ["today", "/cabinet"]]) {
        try {
          await page.goto(BASE + (k === "today" ? "/cabinet/clients" : "/cabinet"), { waitUntil: "domcontentloaded" }); await settle(page);
          const hold = async (route) => { if (route.request().headers()["rsc"]) await new Promise((r) => setTimeout(r, 4000)); await route.continue().catch(() => {}); };
          await page.route("**/*", hold);
          await page.evaluate((h) => { const a = [...document.querySelectorAll(`a[href="${h}"]`)].find((x) => x.offsetParent); a?.click(); }, href);
          await page.waitForTimeout(800);
          await snap(page, `state-loading/${k}-${label}.jpg`, { full: false });
          await page.unroute("**/*", hold); await settle(page);
        } catch (e) { report.push({ key: "state-loading", label: k, error: String(e.message).slice(0, 160) }); }
      }
      try { // офлайн
        await page.goto(BASE + "/cabinet", { waitUntil: "domcontentloaded" }); await settle(page);
        await ctx.setOffline(true);
        await page.evaluate(() => { const a = [...document.querySelectorAll('a[href="/cabinet/clients"]')].find((x) => x.offsetParent); a?.click(); });
        await page.waitForTimeout(2500);
        await snap(page, `state-error/offline-nav-${label}.jpg`, { full: false });
        await ctx.setOffline(false);
      } catch (e) { report.push({ key: "state-error", label: "offline", error: String(e.message).slice(0, 160) }); await ctx.setOffline(false); }
      const overlay = async (name, fn) => {
        try { await fn(); await page.waitForTimeout(700); await snap(page, `state-overlay/${name}-${label}.jpg`, { full: false }); }
        catch (e) { report.push({ key: "state-overlay", label: name, error: String(e.message).slice(0, 160) }); }
      };
      await overlay("quick-appointment", async () => { await page.goto(BASE + "/cabinet#quick-appointment"); await settle(page); });
      await overlay("profile-menu", async () => { await page.goto(BASE + "/cabinet"); await settle(page); await page.getByRole("button", { name: "Профиль и настройки" }).filter({ visible: true }).first().click(); });
      await overlay("photo-viewer", async () => {
        await page.goto(BASE + "/cabinet/clients/" + routes.client + "#photos"); await settle(page);
        const tile = page.locator("a.photo-tile").filter({ visible: true }).first();
        await tile.click({ timeout: 8000 });
      });
      await overlay("close-visit", async () => { await page.goto(BASE + "/cabinet/appointments/" + routes.upcoming); await settle(page); await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight * 0.45)); });
      await ctx.close();
      // ошибки форм и админ-оверлеи
      const g = await makeContext("chromium", device, theme, "guest"); const gp = await g.newPage();
      try {
        await gp.goto(BASE + "/login"); await settle(gp);
        await gp.getByLabel("Почта").fill("nobody-shoot@example.test");
        await gp.getByLabel("Пароль", { exact: true }).fill("wrong-password-123");
        await gp.getByRole("button", { name: "Войти", exact: true }).click();
        await gp.waitForTimeout(2000);
        await snap(gp, `state-error/login-wrong-${label}.jpg`, { full: false });
      } catch (e) { report.push({ key: "state-error", label: "login", error: String(e.message).slice(0, 160) }); }
      await g.close();
      const a = await makeContext("chromium", device, theme, "admin"); const ap = await a.newPage();
      try {
        await ap.goto(BASE + "/admin"); await settle(ap);
        await ap.keyboard.press("Meta+k"); await ap.waitForTimeout(700);
        await snap(ap, `state-overlay/admin-cmdk-${label}.jpg`, { full: false });
      } catch (e) { report.push({ key: "state-overlay", label: "cmdk", error: String(e.message).slice(0, 160) }); }
      await a.close();
    });
  }
  let i = 0;
  await Promise.all(Array.from({ length: WORKERS }, async () => { while (i < jobs.length) await jobs[i++](); }));
}

// ---------- галерея ----------
export function gallery(dir, title) {
  const sections = readdirSync(dir).filter((d) => statSync(join(dir, d)).isDirectory()).sort();
  const order = ["today", "clients", "client", "client-plan", "client-finances", "appointment-upcoming", "appointment-done", "photo", "finances", "analytics", "growth", "retention", "stock", "settings", "settings-services", "pro"];
  sections.sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99) || a.localeCompare(b));
  const body = sections.map((s) => {
    const files = readdirSync(join(dir, s)).filter((f) => f.endsWith(".jpg")).sort();
    return `<section id="${s}"><h2>${s} <small>${files.length}</small></h2><div class="g">${files.map((f) =>
      `<figure data-name="${f}"><a href="${s}/${f}" target="_blank"><img loading="lazy" src="${s}/${f}"></a><figcaption>${f.replace(".jpg", "")}</figcaption></figure>`).join("")}</div></section>`;
  }).join("\n");
  writeFileSync(join(dir, "index.html"), `<!doctype html><meta charset="utf-8"><title>${title}</title>
<style>body{font:14px system-ui;margin:0;background:#f4f4f2;color:#121826}header{position:sticky;top:0;background:#fff;padding:10px 16px;border-bottom:1px solid #ddd;z-index:2;display:flex;gap:12px;flex-wrap:wrap;align-items:center}
section{padding:12px 16px}h2{margin:16px 0 8px;font-size:16px}h2 small{color:#888;font-weight:400}.g{display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start}
figure{margin:0;background:#fff;border:1px solid #ddd;border-radius:8px;padding:6px;width:220px}figure img{width:100%;max-height:420px;object-fit:cover;object-position:top;display:block;border-radius:4px}
figcaption{font-size:11px;color:#555;margin-top:4px;word-break:break-all}nav a{margin-right:8px;font-size:12px}</style>
<header><b>${title}</b><input id="f" placeholder="фильтр: 390 dark webkit…" style="padding:6px 8px;min-width:260px"><nav>${sections.map((s) => `<a href="#${s}">${s}</a>`).join("")}</nav></header>${body}
<script>f.oninput=()=>{const t=f.value.trim().split(/\\s+/).filter(Boolean);document.querySelectorAll('figure').forEach(x=>{x.style.display=t.every(w=>x.dataset.name.includes(w))?'':'none'})}</script>`);
}

try {
  const t0 = Date.now();
  if (!SKIP_PAGES) await pagesRun();
  if (flag("states") || SKIP_PAGES) await statesRun();
  gallery(OUT, `Glow Data · ${arg("out", "before")}`);
  writeFileSync(join(OUT, `report-${SET}${ONLY ? "-partial" : ""}.json`), JSON.stringify(report, null, 1));
  const errors = report.filter((r) => r.error), wide = report.filter((r) => r.overflow > 0), bad = report.filter((r) => r.status >= 400);
  console.log(`\nготово за ${Math.round((Date.now() - t0) / 1000)} с: ${report.length} кадров, ошибок ${errors.length}, прокрутка вбок ${wide.length}, статус ≥400 ${bad.length}`);
  for (const r of [...errors, ...wide].slice(0, 40)) console.log(JSON.stringify(r));
} finally {
  dropAdmin();
  await Promise.all(Object.values(browsers).map(async (b) => (await b).close()));
}
