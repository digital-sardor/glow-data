// Полная матрица на рабочем интерфейсе. Запуск из web: N2_LAYOUT_SKETCHES=0 npm run test:n2:layout.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { authenticate, base, browserForTest, query } from "./local.mjs";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { additionalScreens, publishedModules, workingScreens } from "./helpers/n2-layout-screens.mjs";
import { compactHeights } from "./helpers/layout-heights.mjs";
import { withLayoutCabinet } from "./helpers/n2-layout-fixture.mjs";

const web = fileURLToPath(new URL("../", import.meta.url));
const sizes = { 360: 800, 375: 812, 390: 844, 440: 956, 768: 1024, 1024: 768, 1366: 768, 1440: 900, 1720: 890, ...compactHeights };
const list = (key, fallback) => process.env[key]?.split(",").map(s => s.trim()) ?? fallback;
// На общем dev-сервере Next может перезагрузить вкладку, пока меняется другой модуль.
// Повторяем только прерванную навигацию. Ошибки HTTP, геометрии и отсутствующие элементы остаются ошибками.
async function acrossReload(page, visit) {
  for (let attempt = 0; ; attempt++) {
    try { return await visit(); }
    catch (error) {
      if (attempt >= 2 || page.isClosed() || !/context was destroyed|frame was detached|ERR_ABORTED|NS_BINDING_ABORTED/i.test(error.message)) throw error;
      await page.waitForTimeout(750);
    }
  }
}

async function openScreen(page, screen) {
  const response = await page.goto(screen.path, { waitUntil: "load", timeout: 60000 });
  assert.equal(response?.status(), 200, "Ответ сервера");
  assert.equal(new URL(page.url()).pathname, new URL(screen.path, base).pathname, "Открылся другой экран");
  if (screen.prepare) await screen.prepare(page);
  await page.locator(screen.selector).first().waitFor({ state: "visible", timeout: 12000 });
  await page.locator(".skel:visible").first().waitFor({ state: "hidden" });
  if (screen.name === "photo") await page.locator(".pv img").evaluate(img => img.decode());
  await page.evaluate(() => document.fonts.ready);
}

async function measureScreen(page, audit, screen, { tier, widths, themes, shots }) {
  const measured = [];
  const measure = async state => {
    for (const width of widths) {
      await page.setViewportSize({ width, height: sizes[width] });
      await page.locator(screen.selector).first().waitFor();
      for (const theme of themes) {
        await page.emulateMedia({ colorScheme: theme });
        await page.waitForFunction(t => document.documentElement.dataset.theme === t, theme);
        // Окончание смены темы и адаптивного переноса. Скрытая вкладка или
        // приостановленный браузером эффект не должны удерживать тест бессрочно.
        await page.waitForTimeout(250);
        const problems = await page.evaluate(audit, { touch: width < 1024, scope: screen.scope || null, viewportWidth: width });
        const viewport = await page.evaluate(() => ({
          inner: innerWidth, document: document.documentElement.scrollWidth, offset: scrollX,
        }));
        if (viewport.inner !== width) problems.push({ kind: "Прокрутка вбок",
          text: `Окно ${viewport.inner}, документ ${viewport.document}, сдвиг ${viewport.offset} при ширине ${width}`, where: "html" });
        measured.push({ tier, screen: screen.name, state, width, height: sizes[width], theme, problems });
        if (shots) await page.screenshot({ path: join(shots, [tier, screen.name, state, width, theme].join("-") + ".png") });
      }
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
  const widths = list("N2_LAYOUT_WIDTHS", Object.keys(sizes).filter(width => width !== "390")).map(Number);
  const themes = list("N2_LAYOUT_THEMES", ["light", "dark"]);
  const tiers = list("N2_LAYOUT_TIERS", ["basic", "pro"]);
  for (const width of widths) assert.ok(Object.hasOwn(sizes, width));
  for (const theme of themes) assert.ok(["light", "dark"].includes(theme));
  for (const tier of tiers) assert.ok(["basic", "pro"].includes(tier));
  // В WebKit при горячей смене темы часть невидимого текста может один кадр
  // сохранять старый цвет. Открываем каждую тему с первого кадра в своём контексте.
  const palettes = process.env.TEST_BROWSER === "webkit" ? themes.map(theme => [theme]) : [themes];
  const devices = [true, false].flatMap(touch => {
    const deviceWidths = widths.filter(width => (width < 1024) === touch);
    return deviceWidths.length ? palettes.map(palette => ({ touch, deviceWidths, palette })) : [];
  });
  const names = list("N2_LAYOUT_SCREENS", null);
  const root = join(web, "tmp/night2/L");
  await mkdir(root, { recursive: true });
  const report = await mkdtemp(join(root, "run-"));
  console.log("Отчёт рабочего кабинета:", report);
  const rows = [];
  const errors = [];
  const shots = process.env.N2_LAYOUT_SHOTS;
  if (shots) await mkdir(shots, { recursive: true });
  await withLayoutCabinet(async (user, id, ids) => withTestCabinet("layout-welcome", async newcomer => {
    const browser = await browserForTest();
    const environment = { browser: browser.browserType().name(), version: browser.version(),
      startedAt: new Date().toISOString(), candidates: process.env.N2_LAYOUT_CANDIDATES === "1", widths, themes, tiers };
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
      const enabled = await acrossReload(discovery, () => publishedModules(discovery, ids));
      console.log("Входы модулей в Pro:", enabled);
      for (const tier of tiers) {
        query(`insert into glow.cabinet_prefs (cabinet_id,key,value) values ('${id}','cabinet-tier','${tier}')
          on conflict(cabinet_id,key) do update set value=excluded.value`);
        await newcomer.inCabinet(sql => sql`insert into glow.cabinet_prefs (key,value) values ('cabinet-tier',${tier})
          on conflict(cabinet_id,key) do update set value=excluded.value`);
        const extra = await acrossReload(discovery, () => additionalScreens(discovery, ids, enabled));
        if (process.env.N2_LAYOUT_CANDIDATES === "1") {
          const expected = ["growth", "growth-search", "growth-import", "growth-import-preview", "growth-archive", "growth-new", "growth-feedback"];
          expected.push("finance-tab-dynamics", "finance-tab-clients", "finance-tab-services", "finance-tab-operations");
          if (tier === "pro") expected.push("growth-windows", "growth-price", "medical-show", "medical-show-exit", "medical-passport", "notifications",
            "finance-tab-planning", "retention-tab-queue", "retention-tab-care", "retention-tab-sources");
          for (const name of expected) assert.ok(extra.some(s => s.name === name), "Нет входа в " + name + " для " + tier);
        }
        const screens = [...workingScreens(ids, tier, enabled), ...extra].filter(screen => !names || names.includes(screen.name));
        for (const { touch, deviceWidths, palette } of devices) {
          const width = deviceWidths[0];
          const context = await browser.newContext({ baseURL: base.href, viewport: { width, height: sizes[width] }, isMobile: touch,
            hasTouch: touch, locale: "ru-RU", timezoneId: "Asia/Tashkent", colorScheme: palette[0], reducedMotion: "reduce" });
          await context.addInitScript(choice => localStorage.setItem("glow-theme", choice), palette.length === 1 ? palette[0] : "system");

          try {
            for (const screen of screens) {
              await context.addCookies(screen.name === "welcome" ? welcomeCookies : cookies);
              const page = await context.newPage();
              page.setDefaultTimeout(10000);
              try {
                const timer = setTimeout(() => { void page.close().catch(() => {}); }, 90000);
                try {
                  rows.push(...await acrossReload(page, () => measureScreen(page, audit, screen, { tier, widths: deviceWidths, themes: palette, shots })));
                } finally { clearTimeout(timer); }
              } catch (error) {
                errors.push({ tier, widths: deviceWidths, screen: screen.name, error: error.message.split("\n").slice(0, 8).join(" ") });
                console.error("Не проверен экран", tier, width, screen.name, errors.at(-1).error);
              } finally { await page.close(); }
              // При диагностике видно, на каком экране остановился локальный сервер.
              if (process.env.N2_LAYOUT_TRACE) console.log(tier, deviceWidths.join("/"), screen.name, rows.length);
            }
          } finally { await context.close(); }
          await writeFile(join(report, "matrix.json"), JSON.stringify({ environment, rows, errors }, null, 2));
          console.log(tier, deviceWidths.join("/"), "проверено видов", rows.length, "с замечаниями", rows.filter(r => r.problems.length).length);
        }
      }
    } finally { await browser.close(); }
  }));
  assert.ok(rows.length, "Пустая матрица");
  if (names) for (const name of names) assert.ok(rows.some(r => r.screen === name), "Не проверен " + name);
  const defects = [...new Set(rows.flatMap(r => r.problems.map(p => [r.screen, p.kind, p.where, p.text].join(" | "))))].sort();
  await writeFile(join(report, "findings.txt"), defects.join("\n") + "\n");
  const locations = new Map();
  for (const row of rows) for (const problem of row.problems) {
    const key = [row.screen, problem.kind, problem.where].join(" | ");
    const location = locations.get(key) ?? { example: problem.text, variants: new Set() };
    location.variants.add([row.tier, row.width, row.theme, row.state].join("/"));
    locations.set(key, location);
  }
  const summary = [...locations].map(([key, item]) => key + " | " + item.example + " | " + [...item.variants].join(", "));
  await writeFile(join(report, "locations.txt"), [...summary, ...errors.map(e => e.screen + ": " + e.error)].join("\n"));
  console.log("Рабочий кабинет: проверено видов", rows.length, "разных замечаний", defects.length, "ошибок открытия", errors.length);
  assert.equal(errors.length, 0, "Часть экранов не открылась, см. matrix.json");
  assert.equal(defects.length, 0, "Замечания рабочего кабинета, см. findings.txt");
}
