// Полная матрица на рабочем интерфейсе. Запуск из web: N2_LAYOUT_SKETCHES=0 npm run test:n2:layout.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { authenticate, base, browserForTest, credentials, query } from "./local.mjs";
import { withTestCabinet, disposeTestCabinet } from "./helpers/n2-cabinet.mjs";
import { additionalScreens, workingScreens } from "./helpers/n2-layout-screens.mjs";
import { data } from "../scripts/demo-cabinet-data.mjs";

const web = fileURLToPath(new URL("../", import.meta.url));
const sizes = { 375: 812, 440: 956, 768: 1024, 1440: 900 };
const list = (key, fallback) => process.env[key]?.split(",").map(s => s.trim()) ?? fallback;
const uuid = /^[a-f0-9-]{36}$/;

async function fixture(work) {
  const user = credentials("n2-layout");
  try {
    execFileSync(process.execPath, ["scripts/load-demo-cabinet.mjs"], {
      cwd: web, env: { ...process.env, DEMO_CABINET_EMAIL: user.email, DEMO_CABINET_PASSWORD: user.password }, stdio: "pipe",
    });
    const id = query(`select cabinet_id from glow.accounts where email='${user.email}'`);
    assert.match(id, uuid);
    const ids = JSON.parse(query(`select json_build_object(
      'client',(select id from glow.clients where cabinet_id='${id}' and name='Дилноза Юсупова'),
      'photo',(select id from glow.photos where cabinet_id='${id}' and uploaded_at is not null limit 1),
      'service',(select service_id from glow.service_passports where cabinet_id='${id}' and norm_milli>0 limit 1),
      'closed',(select appointment_id from glow.visits where cabinet_id='${id}' order by visited_on desc limit 1),
      'open',(select a.id from glow.appointments a where a.cabinet_id='${id}' and not exists
        (select 1 from glow.visits v where v.cabinet_id=a.cabinet_id and v.appointment_id=a.id) order by a.scheduled_on limit 1))`));
    for (const value of Object.values(ids)) assert.match(value, uuid);
    await work(user, id, { ...ids, day: data.meta.scenarioDay, from: data.meta.period.from, to: data.meta.today });
  } finally {
    await disposeTestCabinet(user.email);
  }
}

async function openScreen(page, screen) {
  const response = await page.goto(screen.path, { waitUntil: "load", timeout: 60000 });
  assert.equal(response?.status(), 200, "Ответ сервера");
  assert.equal(new URL(page.url()).pathname, new URL(screen.path, base).pathname, "Открылся другой экран");
  if (screen.prepare) await screen.prepare(page);
  await page.locator(screen.selector).first().waitFor({ state: "visible", timeout: 8000 });
  if (screen.name === "photo") await page.locator(".pv img").evaluate(img => img.decode());
  await page.evaluate(() => document.fonts.ready);
}

async function measureScreen(page, audit, screen, { tier, width, themes, shots }) {
  const measured = [];
  const measure = async state => {
    for (const theme of themes) {
      await page.emulateMedia({ colorScheme: theme });
      await page.waitForFunction(t => document.documentElement.dataset.theme === t, theme);
      await page.evaluate(async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const transitions = document.getAnimations().filter(animation =>
          animation.playState === "running" && animation.effect?.getComputedTiming().endTime < 1000);
        await Promise.allSettled(transitions.map(animation => animation.finished));
      });
      const problems = await page.evaluate(audit, { touch: width < 1024, scope: screen.scope || null });
      const inner = await page.evaluate(() => innerWidth);
      if (inner !== width) problems.push({ kind: "Прокрутка вбок", text: `Окно ${inner} при ширине ${width}`, where: "html" });
      measured.push({ tier, screen: screen.name, state, width, theme, problems });
      if (shots) await page.screenshot({ path: join(shots, [tier, screen.name, state, width, theme].join("-") + ".png") });
    }
  };

  await openScreen(page, screen);
  await measure("начальный");
  if (screen.expand && await page.locator("details:not([open]):visible").count()) {
    await page.locator("details").evaluateAll(items => items.forEach(el => { el.open = true; }));
    await measure("раскрытый");
  }
  return measured;
}

export async function checkWorkingLayout(audit) {
  const widths = list("N2_LAYOUT_WIDTHS", Object.keys(sizes)).map(Number);
  const themes = list("N2_LAYOUT_THEMES", ["light", "dark"]);
  const tiers = list("N2_LAYOUT_TIERS", ["basic", "pro"]);
  for (const width of widths) assert.ok(Object.hasOwn(sizes, width));
  for (const theme of themes) assert.ok(["light", "dark"].includes(theme));
  for (const tier of tiers) assert.ok(["basic", "pro"].includes(tier));
  const names = list("N2_LAYOUT_SCREENS", null);
  const root = join(web, "tmp/night2/L");
  await mkdir(root, { recursive: true });
  const report = await mkdtemp(join(root, "run-"));
  console.log("Отчёт рабочего кабинета:", report);
  const rows = [];
  const errors = [];
  const shots = process.env.N2_LAYOUT_SHOTS;
  if (shots) await mkdir(shots, { recursive: true });
  await fixture(async (user, id, ids) => withTestCabinet("layout-welcome", async newcomer => {
    const browser = await browserForTest();
    try {
      const onboarding = await browser.newContext({ baseURL: base.href });
      await authenticate(await onboarding.newPage(), newcomer, false);
      const welcomeCookies = await onboarding.cookies();
      await onboarding.close();
      query(`delete from glow.profiles where cabinet_id='${newcomer.id}'`);
      const login = await browser.newContext({ baseURL: base.href });
      await authenticate(await login.newPage(), user, false);
      const cookies = await login.cookies();
      const discovery = await login.newPage();
      for (const tier of tiers) {
        query(`insert into glow.cabinet_prefs (cabinet_id,key,value) values ('${id}','cabinet-tier','${tier}')
          on conflict(cabinet_id,key) do update set value=excluded.value`);
        await newcomer.inCabinet(sql => sql`insert into glow.cabinet_prefs (key,value) values ('cabinet-tier',${tier})
          on conflict(cabinet_id,key) do update set value=excluded.value`);
        const screens = [...workingScreens(ids, tier), ...await additionalScreens(discovery, ids)].filter(screen => !names || names.includes(screen.name));
        for (const width of widths) {
          const touch = width < 1024;
          const context = await browser.newContext({ baseURL: base.href, viewport: { width, height: sizes[width] }, isMobile: touch,
            hasTouch: touch, locale: "ru-RU", timezoneId: "Asia/Tashkent", colorScheme: themes[0], reducedMotion: "reduce" });
          await context.addInitScript(() => localStorage.setItem("glow-theme", "system"));

          try {
            for (const screen of screens) {
              await context.addCookies(screen.name === "welcome" ? welcomeCookies : cookies);
              const page = await context.newPage();
              page.setDefaultTimeout(10000);
              try {
                rows.push(...await measureScreen(page, audit, screen, { tier, width, themes, shots }));
              } catch (error) {
                errors.push({ tier, width, screen: screen.name, error: error.message.split("\n").slice(0, 3).join(" ") });
                console.error("Не проверен экран", tier, width, screen.name, errors.at(-1).error);
              } finally { await page.close(); }
            }
          } finally { await context.close(); }
          await writeFile(join(report, "matrix.json"), JSON.stringify({ rows, errors }, null, 2));
          console.log(tier, width, "проверено видов", rows.length, "с замечаниями", rows.filter(r => r.problems.length).length);
        }
      }
    } finally { await browser.close(); }
  }));
  assert.ok(rows.length, "Пустая матрица");
  if (names) for (const name of names) assert.ok(rows.some(r => r.screen === name), "Не проверен " + name);
  const defects = [...new Set(rows.flatMap(r => r.problems.map(p => [r.screen, p.kind, p.where, p.text].join(" | "))))].sort();
  await writeFile(join(report, "findings.txt"), defects.join("\n") + "\n");
  console.log("Рабочий кабинет: проверено видов", rows.length, "разных замечаний", defects.length, "ошибок открытия", errors.length);
  assert.equal(errors.length, 0, "Часть экранов не открылась, см. matrix.json");
  assert.equal(defects.length, 0, "Замечания рабочего кабинета, см. findings.txt");
}
