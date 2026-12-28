import assert from "node:assert/strict";
import { chromium } from "playwright";
import { withTestCabinet } from "./helpers/n2-cabinet.mjs";
import { withAdminBrowser } from "./n3-admin-browser-fixture.mjs";
import { authenticate, base } from "./local.mjs";

const notices = new Set();
const policies = [];

async function watch(context) {
  await context.addInitScript(() => document.addEventListener("securitypolicyviolation", event =>
    console.warn("CSP violation", event.violatedDirective, event.blockedURI)));
  context.on("page", page => {
    page.on("console", message => {
      const value = message.text();
      if (/content security policy|CSP violation/i.test(value)) notices.add(value);
    });
    page.on("pageerror", error => notices.add(error.stack ?? error.message));
  });
}

async function visit(page, href) {
  const response = await page.goto(href);
  assert.equal(response?.status(), 200, href);
  policies.push({ page: href, actual: response.headers()["content-security-policy"] ?? "",
    reportOnly: response.headers()["content-security-policy-report-only"] ?? "",
    nonce: await page.locator("script[nonce]").first().evaluateAll(items => items[0]?.nonce) });
}

await withTestCabinet("csp", async user => {
  const setup = await user.inCabinet(async sql => {
    const [{ id: client }] = await sql`insert into glow.clients(name) values ('Учебная клиентка CSP') returning id`;
    const [{ id: service }] = await sql`insert into glow.services(name,price_sum) values ('Процедура курса',1000000) returning id`;
    const [{ id: appointment }] = await sql`insert into glow.appointments(client_id,service_id,scheduled_on,scheduled_at)
      values(${client},${service},glow.business_date(),'11:00') returning id`;
    // Аванс клиентки: «Финансы» показывают плитки и графики, а не пустое состояние (Чистовик) — их стили и проверяет CSP.
    await sql`insert into glow.payments (client_id, recorded_on, amount_sum) values (${client}, glow.business_date(), 1000000)`;
    return { client, appointment };
  });
  const browser = await chromium.launch({ channel: "chrome",
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"] });
  try {
    const context = await browser.newContext({ baseURL: base.href, viewport: { width: 375, height: 812 },
      isMobile: true, hasTouch: true, permissions: ["camera"] });
    await watch(context);
    const page = await context.newPage();
    await visit(page, "/login");
    await authenticate(page, user, false);
    await visit(page, "/cabinet");
    await page.getByRole("heading", { name: "Сегодня", exact: true }).waitFor();
    await visit(page, "/cabinet/clients/" + setup.client);
    await page.getByRole("heading", { name: "Учебная клиентка CSP" }).waitFor();
    await visit(page, "/cabinet/appointments/" + setup.appointment);
    await page.getByRole("button", { name: "По ракурсам", exact: true }).click();
    await page.getByRole("button", { name: "Открыть камеру" }).click();
    await page.waitForFunction(() => [...document.querySelectorAll("video")].some(video => video.videoWidth > 0));
    await page.getByRole("button", { name: "Сохранить кадр" }).click();
    await page.getByText(/^Кадр сохранён/).first().waitFor();
    const image = page.getByRole("region", { name: "Фото текущего приёма" }).locator("img").first();
    await image.scrollIntoViewIfNeeded();
    await image.evaluate(img => img.decode());
    await visit(page, "/cabinet/finances");
    await page.getByText("После препаратов, до общих расходов", { exact: true }).first().waitFor();
    await visit(page, "/cabinet/stock");
    await page.getByRole("heading", { name: "Препараты", exact: true }).waitFor();
  } finally {
    await browser.close();
  }
});

await withAdminBrowser(async ({ context }) => {
  const ctx = await context(375);
  await watch(ctx);
  const page = await ctx.newPage();
  await visit(page, "/admin");
  await page.locator("main").waitFor();
});

const photoOrigin = new URL(process.env.PHOTO_ENDPOINT).origin;
if (notices.size) console.log([...notices].join("\n"));
const nonces = new Set();
for (const { page, actual, reportOnly, nonce } of policies) {
  assert.ok(actual, `CSP должна применяться в браузере на ${page}`);
  assert.equal(reportOnly, "");
  assert.ok(nonce && actual.includes(`'nonce-${nonce}'`));
  assert.ok(!nonces.has(nonce), `Нужен свежий nonce на ${page}`);
  nonces.add(nonce);
  assert.doesNotMatch(actual, /'unsafe-eval'/);
  assert.equal(actual.split("; ").find(part => part.startsWith("connect-src ")), `connect-src 'self' ${photoOrigin}`);
}
assert.deepEqual([...notices], []);
console.log(`CSP действует на ${policies.length} экранах. Chrome не сообщил о нарушениях. Камера, загрузка и закрытая миниатюра работают.`);
