import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, webkit } from "playwright";

import { query } from "../scripts/local-db.mjs";
export { query };
export const base = new URL(process.env.TEST_BASE_URL || "http://127.0.0.1:3000");
assert.ok(["127.0.0.1", "localhost"].includes(base.hostname));

export function cleanCabinet(email) {
  assert.match(email, /^[a-z\d-]+@example\.test$/);
  query(`begin;
    set local session_replication_role = replica;
    create temp table remove_cabinet on commit drop as select id, cabinet_id from glow.accounts where email='${email}';
    delete from glow.sessions where account_id in (select id from remove_cabinet);
    delete from glow.auth_attempts where email='${email}';
    select format('delete from %I.%I where cabinet_id in (select cabinet_id from pg_temp.remove_cabinet)', n.nspname, t.relname)
      from pg_class t join pg_namespace n on n.oid = t.relnamespace
      join pg_attribute a on a.attrelid = t.oid and a.attname = 'cabinet_id' and not a.attisdropped
      where n.nspname = 'glow' and t.relkind in ('r','p') and not t.relispartition
    \\gexec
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

// Между независимыми сценариями тест заменяет весь документ. Дожидаемся завершения запросов
// WebKit, чтобы принудительная навигация не оборвала его фоновые загрузки и dev-инструменты.
export async function openTestPage(page, path) {
  if (page.context().browser()?.browserType().name() === "webkit") await page.waitForLoadState("networkidle");
  return page.goto(path);
}

export async function authenticate(page, user, creating = true) {
  await page.goto(creating ? "/register" : "/login");
  await page.getByLabel("Почта").fill(user.email);
  await page.getByLabel("Пароль", { exact: true }).fill(user.password);
  await page.getByRole("button", { name: creating ? "Создать кабинет" : "Войти", exact: true }).click();
  if (creating) {
    // Шаг «Как вас зовут» после регистрации (D-026, глава «Первый запуск»).
    await page.waitForURL("**/welcome");
    await page.getByLabel("Ваше имя").fill("Тестовый косметолог");
    await page.getByRole("button", { name: "Открыть кабинет" }).click();
  }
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

export async function doubleSubmit(page, button) {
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
      }).then(response => response.status(), () => 0));
    }
    await route.continue();
  };

  await page.route(samePage, handler);
  try {
    await Promise.all([
      page.waitForRequest(request => request.method() === "POST" && samePage(new URL(request.url())), { timeout: 10000 }),
      button.dblclick(),
    ]);
    assert.ok([200, 303].includes(await duplicate), "Повторный POST должен завершиться успешно");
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
