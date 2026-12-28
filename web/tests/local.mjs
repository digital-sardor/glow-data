import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit } from "playwright";

import { query } from "../scripts/local-db.mjs";
export { query };
export const base = new URL(process.env.TEST_BASE_URL || "http://127.0.0.1:3000");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname));

export { cleanCabinet, credentials } from "./helpers/test-fixtures.mjs";

export const browserForTest = () => process.env.TEST_BROWSER === "webkit"
  ? webkit.launch()
  : chromium.launch({ channel: "chrome" });

// Сохраняем исходную проверку на 440. Тот же рабочий сценарий можно пройти
// в коротком окне с масштабом 125%, на большом экране и с касаниями в WebKit.
const profiles = { compact: [911, 460, 1.5], laptop: [1093, 540, 1.25], desktop: [1720, 926, 1], phone: [390, 750, 1], default: [440, 956, 1] };
const [width, height, deviceScaleFactor] = profiles[process.env.TEST_VIEWPORT || "default"];
export const mobileContext = browser => browser.newContext({
  baseURL: base.href,...localTLS(base),serviceWorkers:process.env.TEST_BLOCK_WORKER==="1"?"block":"allow", viewport: { width, height }, isMobile: width < 768, hasTouch: width < 768, deviceScaleFactor,
  locale: "ru-RU", timezoneId: "Asia/Tashkent",
});

// Между независимыми сценариями тест заменяет весь документ. Дожидаемся завершения запросов
// WebKit, чтобы принудительная навигация не оборвала его фоновые загрузки и dev-инструменты.
export async function openTestPage(page, path) {
  if (page.context().browser()?.browserType().name() === "webkit") await page.waitForLoadState("networkidle");
  return page.goto(path);
}

export async function authenticate(page, user, creating = true) {
  const entry = creating ? "/register" : "/login";
  const address = createHash("sha256").update(user.email).digest("hex").slice(0, 8);
  const front = "2001:db8:" + address.slice(0, 4) + ":" + address.slice(4) + "::1";
  const sameEntry = url => url.origin === base.origin && url.pathname === entry;
  // Independent test users represent clients from separate networks. Never alter storage requests.
  const fromNetwork = async route => route.fallback({ headers: { ...route.request().headers(), "x-forwarded-for": front } });
  await page.route(sameEntry, fromNetwork);
  try {
    await page.goto(entry, { waitUntil: "networkidle", timeout: 45000 });
    await page.getByLabel("Почта").fill(user.email);
    await page.getByLabel("Пароль", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: creating ? "Создать кабинет" : "Войти", exact: true }).click({ timeout: 45000 });
    if (creating) {
      await page.waitForURL("**/welcome");
      await page.getByLabel("Ваше имя").fill("Тестовый косметолог");
      await page.getByRole("button", { name: "Открыть кабинет" }).click();
    }
    await page.waitForURL("**/cabinet", { waitUntil: "domcontentloaded", timeout: 45000 });
  } finally {
    await page.unroute(sameEntry, fromNetwork);
  }
  await page.getByRole("heading", { name: "Сегодня", exact: true }).waitFor({ timeout: 45000 });
}

export async function checkMobile(page, name) {
  assert.deepEqual(await page.evaluate(() => [
    innerWidth, document.documentElement.scrollWidth <= innerWidth,
  ]), [width, true], name);
  if (process.env.TEST_SCREENSHOT_DIR) {
    await mkdir(process.env.TEST_SCREENSHOT_DIR, { recursive: true });
    await page.screenshot({ path: join(process.env.TEST_SCREENSHOT_DIR, `${name.replace(/-440$/, "-" + width)}.png`), scale: "css", fullPage: true });
  }
}

export async function checkAmounts(page, expected) {
  for (const [id, amount] of Object.entries(expected)) {
    if (id === "receipts" || id === "refunds") {
      const cash = page.getByTestId("cash");
      await cash.waitFor();
      if (await page.locator(".kpi", { has: cash }).getByText("Возвратов не было", { exact: true }).count()) {
        assert.equal(await page.getByTestId(id).count(), 0, "У кассы без возвратов нет дублирующей строки");
        if (id === "refunds") assert.equal(Number(amount), 0, "Ожидаемые возвраты должны быть нулевыми");
        else assert.equal((await cash.innerText()).replace(/\s/g, ""), Number(amount) + "сум", "Касса равна поступлениям");
        continue;
      }
    }
    const localized = Number(amount).toLocaleString("ru-RU").replace(/\s/g, "\\s");
    await page.getByTestId(id).filter({ hasText: new RegExp(`^${localized} сум$`) }).waitFor();
  }
}

export async function doubleSubmit(page, button, redirectTo) {
  const pathname = new URL(page.url()).pathname;
  const samePage = url => url.pathname === pathname;
  let sendDuplicate;
  const duplicate = new Promise(resolve => { sendDuplicate = resolve; });
  let sent = false;

  const handler = async route => {
    const request = route.request();
    if (request.method() === "POST" && !sent) {
      sent = true;
      const headers = await request.allHeaders();
      delete headers["content-length"];
      sendDuplicate(page.context().request.post(request.url(), {
        headers, data: request.postDataBuffer(), maxRedirects: 0,
      }).then(response => response, () => null));
    }
    await route.continue();
  };

  await page.route(samePage, handler);
  try {
    await Promise.all([
      page.waitForRequest(request => request.method() === "POST" && samePage(new URL(request.url())), { timeout: 10000 }),
      button.dblclick(),
    ]);
    let timeout;
    const response = await Promise.race([duplicate,new Promise((_,reject)=>{
      timeout=setTimeout(()=>reject(new Error("Повторный POST не перехвачен. Проверьте режим service worker.")),15000);
    })]).finally(()=>clearTimeout(timeout));
    assert.ok([200, 303].includes(response?.status()), "Повторный POST должен завершиться успешно");
    if (redirectTo) {
      const result = response.headers()["x-action-redirect"] ?? response.headers().location;
      assert.ok(result?.startsWith(redirectTo), "Повтор команды должен вернуть тот же переход, что и первый запрос");
    }
  } finally {
    await page.unroute(samePage, handler);
  }
}

/** Выход через меню профиля (D-026): аватар → «Выйти» → подтверждение. Фокус в окне — на «Остаться». */
export async function logout(page) {
  if (!(await page.getByRole("button", { name: "Профиль и настройки" }).filter({ visible: true }).count())) await page.goto("/cabinet");
  await page.getByRole("button", { name: "Профиль и настройки" }).filter({ visible: true }).first().click();
  const sheet = page.getByRole("dialog", { name: "Профиль" });
  await sheet.getByRole("radio", { name: "Светлая" }).waitFor();
  await sheet.getByRole("button", { name: "Выйти" }).click();
  const confirm = page.getByRole("dialog", { name: "Выйти из Glow Data?" });
  await confirm.getByRole("button", { name: "Остаться" }).waitFor();
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), "Остаться", "фокус в окне выхода — на «Остаться»");
  await confirm.getByRole("button", { name: "Выйти" }).click();
  await page.waitForURL("**/login");
}

// Разрешение только для одноразового локального HTTPS-сервера WebKit.
export function localTLS(url) {
  return process.env.LOCAL_TEST_TLS==="1" && url.protocol==="https:" && url.hostname==="127.0.0.1"
    ? {ignoreHTTPSErrors:true} : {};
}
