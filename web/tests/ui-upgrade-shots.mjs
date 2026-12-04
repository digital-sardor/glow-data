import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { authenticate, base, browserForTest, query } from "./local.mjs";
import { withDemoCabinet } from "./helpers/n2-layout-fixture.mjs";

const [output, stage, ...requested] = process.argv.slice(2);
if (!output || !stage) throw new Error("Укажите папку и этап снимков.");
const browser = await browserForTest();
const messages = [];
const widths = process.env.UI_UPGRADE_WIDTHS ? process.env.UI_UPGRADE_WIDTHS.split(",").map(Number) : [390, 1440];
assert.ok(widths.length && widths.every(width => width === 390 || width === 1440));
const verify = process.env.UI_UPGRADE_VERIFY === "1";
const contrasts = {};
const policy = new Set();
let checked = 0;
let links = 0;

async function open(page, path) {
  for (let attempt = 0; ; attempt++) {
    try {
      return await page.goto(path, { waitUntil: "domcontentloaded", timeout: 60000 });
    } catch (error) {
      if (attempt >= 2 || !/ERR_ABORTED|context was destroyed/i.test(error.message)) throw error;
      await page.waitForTimeout(350);
    }
  }
}
try {
  if (requested.includes("plan")) {
    const plan = await browser.newPage({ viewport: { width: 1440, height: 960 } });
    await plan.goto(pathToFileURL(resolve("../docs/ui-upgrade/index.html")).href);
    const loaded = await plan.locator("figure img").evaluateAll(async images => {
      for (const image of images) { image.loading = "eager"; await image.decode(); }
      return images.map(image => image.naturalWidth);
    });
    if (loaded.length !== 10) throw new Error("В плане открылись не все снимки.");
    await plan.close();
  }
  await withDemoCabinet("ui-upgrade", async (user, cabinet) => {
    const [client, visit] = query(`select (select id from glow.clients where cabinet_id='${cabinet}' and name='Дилноза Юсупова'),
      (select id from glow.appointments where cabinet_id='${cabinet}' and status='booked'
        order by scheduled_on desc,scheduled_at limit 1)`).split("|");
    const routes = {
      today: "/cabinet", clients: "/cabinet/clients", client: "/cabinet/clients/" + client,
      visit: "/cabinet/appointments/" + visit, finances: "/cabinet/finances", stock: "/cabinet/stock",
      analytics: "/cabinet/analytics", booking: "/cabinet", settings: "/cabinet/settings",
      services: "/cabinet/settings/services", retention: "/cabinet/retention", kit: "/ui-kit",
    };
    for (const width of widths) {
      const context = await browser.newContext({ baseURL: base.href, viewport: { width, height: width === 390 ? 844 : 960 },
        isMobile: width === 390, hasTouch: width === 390, locale: "ru-RU", timezoneId: "Asia/Tashkent", reducedMotion: "reduce" });
      if (verify) await context.addInitScript(() => {
        window.glowPolicyReports = [];
        document.addEventListener("securitypolicyviolation", event => {
          window.glowPolicyReports.push([event.disposition, event.effectiveDirective, event.blockedURI === "inline" ? "inline" : "other"]);
        });
      });
      const page = await context.newPage();
      let route = "login";
      page.on("pageerror", error => messages.push([width, route, "pageerror", error.message]));
      page.on("console", message => {
        if (["error", "warning"].includes(message.type())) messages.push([width, route, message.type(), message.text().slice(0, 3500)]);
      });
      await authenticate(page, user, false);
      for (const theme of ["light", "dark"]) {
        await page.evaluate(theme => localStorage.setItem("glow-theme", theme), theme);
        for (const [name, path] of Object.entries(routes)) {
          if (requested.some(value => value !== "plan") && !requested.includes(name)) continue;
          route = name;
          const response = await open(page, path);
          if (!response?.ok()) throw new Error(name + " " + response?.status());
          if (name === "booking") await page.getByRole("link", { name: "Записать клиента", exact: true }).first().click();
          await page.waitForLoadState("networkidle");
          if (name !== "kit") await page.locator(".skel").first().waitFor({ state: "hidden" });
          await page.evaluate(async () => {
            await document.fonts.ready;
            for (const image of document.images) image.loading = "eager";
            await Promise.race([Promise.allSettled([...document.images].map(image => image.decode())), new Promise(resolve => setTimeout(resolve, 8000))]);
          });
          await mkdir(output, { recursive: true });
          await page.screenshot({ path: join(output, `${stage}-${name}-${width}-${theme}.jpg`), type: "jpeg",
            quality: 79, fullPage: true, animations: "disabled" });
          checked++;
          if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)) messages.push([width, name, "overflow", theme]);
          if (verify) {
            const proof = await page.evaluate(() => {
              const style = getComputedStyle(document.documentElement);
              const canvas = document.createElement("canvas");
              canvas.width = canvas.height = 1;
              const ctx = canvas.getContext("2d", { willReadFrequently: true });
              const luminance = rgb => Array.from(rgb).slice(0, 3).reduce((total, component, i) => {
                const v = component / 255;
                return total + [0.2126, 0.7152, 0.0722][i] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
              }, 0);
              function color(token) {
                ctx.clearRect(0, 0, 1, 1);
                ctx.fillStyle = style.getPropertyValue("--" + token).trim();
                ctx.fillRect(0, 0, 1, 1);
                return luminance(ctx.getImageData(0, 0, 1, 1).data);
              }
              const pairs = [["ink", "surface"], ["ink-3", "bg"], ["on-accent", "accent"], ["accent-ink", "accent-soft"],
                ["bad", "bad-soft"], ["warn", "warn-soft"], ["good", "good-soft"], ["birthday", "birthday-soft"]];
              return {
                ratios: Object.fromEntries(pairs.map(([ink, surface]) => {
                  const a = color(ink), b = color(surface);
                  return [ink + "/" + surface, (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)];
                })),
                reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
                activeTheme: document.documentElement.dataset.theme,
                sheetDuration: document.querySelector(".sheet") && getComputedStyle(document.querySelector(".sheet")).transitionDuration,
                policy: window.glowPolicyReports,
              };
            });
            assert.equal(proof.activeTheme, theme);
            assert.equal(proof.reduced, true);
            if (name === "booking") assert.ok(proof.sheetDuration?.split(",").every(value => parseFloat(value) <= 0.001));
            for (const [pair, ratio] of Object.entries(proof.ratios)) assert.ok(ratio >= 4.5, `${theme} ${pair}: ${ratio}`);
            contrasts[theme] = Object.fromEntries(Object.entries(proof.ratios).map(([key, value]) => [key, value.toFixed(2)]));
            for (const event of proof.policy) policy.add(JSON.stringify(event));
          }
        }
        if (verify) {
          for (const [label, path] of [["Расход", "/cabinet/settings#add-expense"], ["Сверка", "/cabinet#day-cash"]]) {
            route = label;
            const response = await open(page, path);
            assert.ok(response?.ok());
            const anchor = page.locator(path.slice(path.indexOf("#")));
            await anchor.waitFor();
            await page.waitForFunction(id => Boolean(document.getElementById(id)?.closest("details")?.open),
              path.slice(path.indexOf("#") + 1));
            links++;
          }
        }
      }
      await context.close();
    }
  });
} finally {
  await browser.close();
  for (const row of new Set(messages.map(row => JSON.stringify(row)))) console.log(row);
  if (verify) {
    console.log(JSON.stringify({ checked, links, contrasts, policy: [...policy].map(item => JSON.parse(item)) }));
  }
}
if (verify) assert.deepEqual(messages.filter(row => !/report.only/i.test(row[3])), []);
